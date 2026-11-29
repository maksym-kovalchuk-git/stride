-- Адмінка замовлень: читання складу й адреси, зміна статусу лише через функцію з дозволеними
-- переходами, журнал змін.
begin;

-- 1. Адмін бачить склад замовлення й адресу доставки.
-- Для order_items і addresses були лише політики «власник бачить своє» (0001), тож сторінка
-- замовлення в адмінці показала б порожній список товарів і без адреси
create policy "Admins can view all order items"
on public.order_items for select
using (public.is_admin());

create policy "Admins can view all addresses"
on public.addresses for select
using (public.is_admin());

-- 2. Статус — лише через admin_set_order_status.
-- "Admins can update orders" (0002) дозволяла адміну змінити будь-яку колонку: поставити paid
-- неоплаченому, змінити суму, скасувати без повернення товару на склад. Той самий принцип,
-- що з create_order: важливі зміни — лише через функцію, яка перевіряє правила.
-- Привілеї забираємо теж, як insert у 0013: друга лінія захисту, якщо колись хтось помилково
-- додасть дозвільну політику. service_role (webhook, cron) і security definer функції не зачеплені
drop policy "Admins can update orders" on public.orders;
revoke update, delete on public.orders from anon, authenticated;

-- 3. Журнал змін статусу.
-- Вкрадену сесію адміна функція не відрізнить від справжнього адміна, але кожна зміна стає
-- видимою: хто й коли. Заодно — історія замовлення в адмінці.
-- Пише лише admin_set_order_status; клієнтам лише select, і той обмежений RLS до адміна
create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text not null,
  to_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create index idx_order_status_history_order on public.order_status_history (order_id, changed_at);

alter table public.order_status_history enable row level security;

create policy "Admins can view order status history"
on public.order_status_history for select
using (public.is_admin());

revoke all on public.order_status_history from anon, authenticated;
grant select on public.order_status_history to authenticated;

-- 4. Зміна статусу адміном.
--
-- Дозволені переходи:
--   paid       → processing  почали збирати
--   processing → shipped     передали в Нову Пошту
--   shipped    → delivered   отримано
--   paid, processing → cancelled  через cancel_order: товар повертається на склад
-- processing → cancelled покриває й накладений платіж: такі замовлення одразу processing.
-- pending не скасовуємо: покупець може саме зараз платити, а SQL не спитає LiqPay —
-- неоплачені замовлення з карткою скасовує лише cron. Скасоване оплачене замовлення саме
-- потрапляє у фільтр «Потрібне повернення» (cancelled + liqpay_status = success).
--
-- Спершу select ... for update: інакше webhook міг би змінити статус між перевіркою переходу
-- й оновленням. Порядок блокувань «рядок orders → варіанти» (у cancel_order) той самий,
-- що в cancel_order з cron, тож deadlock не виникає.
--
-- is_admin() усередині security definer бачить саме того, хто викликав: auth.uid() бере
-- користувача з JWT запиту, а не з current_user (власника функції).
--
-- Помилки: not_admin (403), order_not_found (404), invalid_status (400), invalid_transition (409)
create function public.admin_set_order_status(p_order_id uuid, p_status text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current text;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  if p_status is null or p_status not in ('processing', 'shipped', 'delivered', 'cancelled') then
    raise exception 'invalid_status';
  end if;

  select o.status into v_current
  from orders o
  where o.id = p_order_id
  for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  -- coalesce: status технічно nullable, а (null, …) not in (…) дає null, і if мовчки пропустив би перехід
  if not coalesce((v_current, p_status) in (
    ('paid', 'processing'),
    ('processing', 'shipped'),
    ('shipped', 'delivered'),
    ('paid', 'cancelled'),
    ('processing', 'cancelled')
  ), false) then
    raise exception 'invalid_transition';
  end if;

  if p_status = 'cancelled' then
    -- Рядок уже заблоковано й статус перевірено, тож cancel_order має спрацювати;
    -- false означало б розбіжність правил між функціями — не мовчимо
    if not public.cancel_order(p_order_id) then
      raise exception 'invalid_transition';
    end if;
  else
    update orders set status = p_status where id = p_order_id;
  end if;

  insert into order_status_history (order_id, from_status, to_status, changed_by)
  values (p_order_id, v_current, p_status, auth.uid());

  return p_status;
end;
$$;

-- Як у 0010: Supabase видає execute PUBLIC і anon за замовчуванням — спершу забираємо.
-- authenticated отримує execute, а не-адміна функція відсіює сама (not_admin)
revoke execute on function public.admin_set_order_status(uuid, text) from public, anon;
grant execute on function public.admin_set_order_status(uuid, text) to authenticated;

commit;
