-- ТТН Нової Пошти, крок назад для помилкового статусу, причина в журналі.
begin;

-- 1. Номер ТТН.
-- Без нього «відправлено» нічого не означає ні для адміна, ні для покупця, тож правило
-- «без ТТН не відправити» живе в базі, а не лише у формі: серверну дію можна викликати
-- напряму POST-запитом. ТТН Нової Пошти — 14 цифр; пробіли прибирає серверна дія, база
-- приймає лише чистий номер (порушення → 23514)
alter table public.orders
  add column np_ttn text,
  add constraint orders_np_ttn_format check (np_ttn ~ '^\d{14}$');

-- Одна накладна — одне замовлення: той самий номер у другому замовленні база відхилить (23505)
create unique index orders_np_ttn_unique on public.orders (np_ttn) where np_ttn is not null;

-- 2. Причина зміни статусу.
-- Обов'язкова для кроку назад: у журналі видно не лише «Відправлено → В обробці», а й чому.
-- Якщо хтось із вкраденою сесією почне відкочувати замовлення, це буде видно разом з поясненням
alter table public.order_status_history add column reason text;

-- 3. Нова сигнатура admin_set_order_status.
-- (uuid, text, text, text) — інша функція, ніж (uuid, text): create or replace лишив би стару,
-- і через неї можна було б відправити замовлення без ТТН чи відкотити без причини (як у 0012)
drop function public.admin_set_order_status(uuid, text);

-- Дозволені переходи:
--   уперед:
--     paid       → processing  почали збирати
--     processing → shipped     передали в Нову Пошту; потрібна ТТН
--     shipped    → delivered   отримано
--     paid, processing → cancelled  через cancel_order: товар повертається на склад
--   назад (лише на один крок, лише з причиною):
--     processing → paid        лише для card_online: накладений платіж створюється одразу
--                              processing, і «назад у paid» позначив би неоплачене оплаченим
--     shipped    → processing  ТТН очищаємо: заодно це спосіб виправити помилковий номер
--     delivered  → shipped
-- Ці статуси нічого не змінюють «у світі» (склад, гроші, резерв), тож відкат безпечний.
-- Скасування незворотне: товар уже повернувся на склад і його могли купити. Помилково
-- скасоване — нове замовлення; «відновити скасоване» з перевіркою залишків — колись окремо.
--
-- Блокування, is_admin() і порядок «рядок orders → варіанти» — як у 0015.
--
-- Помилки: not_admin (403), order_not_found (404), invalid_status (400), invalid_transition (409),
-- ttn_required (400), reason_required (400), reason_too_long (400);
-- з обмежень таблиці: 23514 — формат ТТН, 23505 — ТТН уже в іншому замовленні
create function public.admin_set_order_status(
  p_order_id uuid,
  p_status text,
  p_ttn text default null,
  p_reason text default null
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current text;
  v_payment_method text;
  v_is_back boolean;
  v_ttn text := nullif(btrim(p_ttn), '');
  v_reason text := nullif(btrim(p_reason), '');
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  if p_status is null or p_status not in ('paid', 'processing', 'shipped', 'delivered', 'cancelled') then
    raise exception 'invalid_status';
  end if;

  select o.status, o.payment_method into v_current, v_payment_method
  from orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  v_is_back := coalesce((v_current, p_status) in (
    ('shipped', 'processing'),
    ('delivered', 'shipped')
  ), false)
  or (v_current = 'processing' and p_status = 'paid' and v_payment_method = 'card_online');

  -- coalesce: status технічно nullable, а (null, …) in (…) дає null, і if мовчки пропустив би перехід
  if not v_is_back and not coalesce((v_current, p_status) in (
    ('paid', 'processing'),
    ('processing', 'shipped'),
    ('shipped', 'delivered'),
    ('paid', 'cancelled'),
    ('processing', 'cancelled')
  ), false) then
    raise exception 'invalid_transition';
  end if;

  if v_is_back and v_reason is null then
    raise exception 'reason_required';
  end if;

  if length(v_reason) > 500 then
    raise exception 'reason_too_long';
  end if;

  if p_status = 'cancelled' then
    -- Рядок уже заблоковано й статус перевірено, тож cancel_order має спрацювати;
    -- false означало б розбіжність правил між функціями — не мовчимо
    if not public.cancel_order(p_order_id) then
      raise exception 'invalid_transition';
    end if;
  elsif p_status = 'shipped' and not v_is_back then
    if v_ttn is null then
      raise exception 'ttn_required';
    end if;
    update orders set status = p_status, np_ttn = v_ttn where id = p_order_id;
  elsif v_current = 'shipped' and p_status = 'processing' then
    -- Посилку не передано: старий номер більше нічого не доводить
    update orders set status = p_status, np_ttn = null where id = p_order_id;
  else
    -- p_ttn для інших переходів ігноруємо; delivered → shipped лишає наявну ТТН
    update orders set status = p_status where id = p_order_id;
  end if;

  insert into order_status_history (order_id, from_status, to_status, changed_by, reason)
  values (p_order_id, v_current, p_status, auth.uid(), v_reason);

  return p_status;
end;
$$;

-- Як у 0015: спершу забираємо execute у PUBLIC і anon, далі authenticated, а не-адміна
-- функція відсіює сама (not_admin)
revoke execute on function public.admin_set_order_status(uuid, text, text, text) from public, anon;
grant execute on function public.admin_set_order_status(uuid, text, text, text) to authenticated;

commit;
