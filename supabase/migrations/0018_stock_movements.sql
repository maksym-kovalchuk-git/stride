-- Зміна залишків адміном: лише на різницю (delta), лише через функцію, з журналом.
--
-- Чому delta, а не «виставити залишок»: create_order і cancel_order змінюють stock під
-- блокуванням. Якщо адмін прочитав 10, а поки він друкував, хтось купив пару, то «виставити 15»
-- перезаписало б покупку, і склад розійшовся б з резервом. «+5» до того, що є зараз, — ні.
--
-- Звірка складу: адмін бачить «у продажу» (stock), «зарезервовано» (пари в замовленнях pending,
-- paid, processing) і «має бути на полиці» (сума). Розбіжність з полицею вводить різницею
-- як коригування. Резерв рахує лише інтерфейс, окремої функції не потрібно.
begin;

-- 1. Журнал рухів.
-- kind явно, а не за знаком: «+3» буває і приходом, і коригуванням («знайшли ще 3 пари поза обліком»).
--   arrival    прихід: лише delta > 0, причина необов'язкова (номер поставки тощо);
--   correction коригування: будь-який знак, крім нуля, причина обов'язкова — облік розійшовся
--              з реальністю, і треба знати чому.
-- stock_after — залишок одразу після зміни: за журналом можна відновити історію залишку,
-- не перераховуючи всі рухи. Варіант із рухами не видалити (restrict за замовчуванням) —
-- як і варіант із замовленнями: приховувати, а не видаляти
create table public.stock_movements (
  id bigint generated always as identity primary key,
  variant_id uuid not null references public.product_variants(id),
  kind text not null check (kind in ('arrival', 'correction')),
  delta integer not null check (delta <> 0),
  stock_after integer not null check (stock_after >= 0),
  reason text check (reason is null or length(reason) <= 500),
  changed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint stock_movements_arrival_positive check (kind <> 'arrival' or delta > 0),
  constraint stock_movements_correction_reason check (kind <> 'correction' or reason is not null)
);

create index idx_stock_movements_variant on public.stock_movements (variant_id, created_at);

alter table public.stock_movements enable row level security;

create policy "Admins can view stock movements"
on public.stock_movements for select
using (public.is_admin());

-- Пише лише admin_adjust_stock; клієнтам лише select, і той обмежений RLS до адміна
revoke all on public.stock_movements from anon, authenticated;
grant select on public.stock_movements to authenticated;

-- 2. Пряму зміну stock забираємо.
-- "Admins can manage variants" (0002) — for all, тож адмін міг би виставити stock напряму в обхід
-- журналу. Як з role у 0013: забираємо update цілком і повертаємо лише потрібні колонки.
-- Insert теж без stock: новий варіант стартує з 0 (default), а товар на нього — приходом.
-- create_order, cancel_order і admin_adjust_stock — security definer, їх це не зачіпає
revoke insert, update on public.product_variants from anon, authenticated;
grant insert (product_id, size, color, sku, price_override) on public.product_variants to authenticated;
grant update (size, color, sku, price_override) on public.product_variants to authenticated;

-- 3. Зміна залишку.
-- Умова stock + delta >= 0 — у самому update: між читанням і записом залишок могло змінити
-- замовлення, а так перевірка й зміна атомарні. Блокується один рядок варіанта, тож з порядком
-- блокувань create_order / cancel_order (orders → варіанти за id) deadlock не виникає.
--
-- Помилки: not_admin (403), invalid_kind (400), invalid_delta (400), reason_required (400),
-- reason_too_long (400), variant_not_found (404), stock_would_be_negative (409)
create function public.admin_adjust_stock(
  p_variant_id uuid,
  p_kind text,
  p_delta integer,
  p_reason text default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(p_reason), '');
  v_stock integer;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  if p_kind is null or p_kind not in ('arrival', 'correction') then
    raise exception 'invalid_kind';
  end if;

  if p_delta is null or p_delta = 0 or (p_kind = 'arrival' and p_delta < 0) then
    raise exception 'invalid_delta';
  end if;

  if p_kind = 'correction' and v_reason is null then
    raise exception 'reason_required';
  end if;

  if length(v_reason) > 500 then
    raise exception 'reason_too_long';
  end if;

  update product_variants
  set stock = stock + p_delta
  where id = p_variant_id
    and stock + p_delta >= 0
  returning stock into v_stock;

  if not found then
    -- Розрізняємо причину лише для тексту помилки: рядок уже не змінено
    if exists (select 1 from product_variants where id = p_variant_id) then
      raise exception 'stock_would_be_negative';
    end if;
    raise exception 'variant_not_found';
  end if;

  insert into stock_movements (variant_id, kind, delta, stock_after, reason, changed_by)
  values (p_variant_id, p_kind, p_delta, v_stock, v_reason, auth.uid());

  return v_stock;
end;
$$;

-- Як у 0015: спершу забираємо execute у PUBLIC і anon, далі authenticated, а не-адміна
-- функція відсіює сама (not_admin)
revoke execute on function public.admin_adjust_stock(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_adjust_stock(uuid, text, integer, text) to authenticated;

commit;
