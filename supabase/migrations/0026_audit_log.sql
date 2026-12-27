-- Журнал дій: хто, коли й що змінив у каталозі, замовленнях і профілях.
--
-- Пишуть лише тригери (security definer) — клієнт не може ні додати подію, ні змінити чи
-- стерти наявну. Події входу й реєстрації додасть код окремим комітом через service role.
--
-- Навмисно не журналюємо:
--  - кошик: він живе в браузері, сервер про нього не знає;
--  - персональні дані: для замовлення — статус, сума, спосіб оплати, але не ім'я, телефон
--    чи адресу; для профілю — назви змінених полів, але не значення (крім role);
--  - зміну stock у варіантах: її роблять create_order і cancel_order при кожному замовленні.
--    Для залишків є stock_movements, продажі видно в замовленнях.
--
-- Тригер на orders закриває пункт README «Повний журнал статусів»: сюди потрапляє кожна
-- зміна статусу, зокрема оплата (webhook, звірка) й автоскасування (cron), з позначкою джерела
begin;

-- 1. Таблиця
create table public.audit_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- null — система (webhook, звірка, cron) або гість; видалений користувач теж стає null
  actor_id uuid references auth.users(id) on delete set null,
  actor_kind text not null check (actor_kind in ('admin', 'customer', 'guest', 'system')),
  -- insert / update / delete для каталогу; order_created, status_changed, … для замовлень
  action text not null,
  -- Назва таблиці: products, orders, profiles, …
  entity text not null,
  -- text, а не uuid: у майбутніх подій (вхід, реєстрація) ідентифікатор може бути іншим
  entity_id text,
  changes jsonb
);

-- Сторінка журналу — новіші першими; id — другий ключ для стабільного порядку
create index audit_log_created_at_idx on public.audit_log (created_at desc, id desc);
-- Історія одного запису: «що відбувалось із замовленням X»
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

-- Лише для додавання: клієнти не пишуть і не змінюють. Читає лише адмін.
-- service_role (запис подій входу з коду) прав не втрачає: revoke його не стосується
alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

create policy "Admins can view audit log"
on public.audit_log for select to authenticated
using (public.is_admin());

-- 2. Хто діє.
-- Без JWT (auth.uid() is null) — service role або cron: webhook і звірка LiqPay, автоскасування,
-- create_order (його викликає сервер сервісним ключем — тому order_created визначає автора сам)
create function public.audit_actor_kind()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when auth.uid() is null then 'system'
    when public.is_admin() then 'admin'
    else 'customer'
  end
$$;

-- 3. Каталог: загальний тригер з різницею полів.
-- Аргументи тригера — колонки, які не журналюємо (stock у варіантах).
-- Видалення товару каскадно видаляє варіанти й фото — кожне потрапить у журнал окремо
create function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  -- Без аргументів TG_ARGV — null, а jsonb - null дає null: усі зміни зникли б мовчки
  v_skip text[] := coalesce(tg_argv, '{}'::text[]);
  v_old jsonb;
  v_new jsonb;
  v_changes jsonb;
  v_id text;
begin
  if tg_op = 'INSERT' then
    v_changes := to_jsonb(new) - v_skip;
    v_id := new.id::text;
  elsif tg_op = 'DELETE' then
    v_changes := to_jsonb(old) - v_skip;
    v_id := old.id::text;
  else
    v_old := to_jsonb(old) - v_skip;
    v_new := to_jsonb(new) - v_skip;
    -- Лише змінені поля: {"name": {"old": "…", "new": "…"}}
    select jsonb_object_agg(key, jsonb_build_object('old', v_old -> key, 'new', value))
    into v_changes
    from jsonb_each(v_new)
    where value is distinct from v_old -> key;
    -- Змінилось лише те, що не журналюємо (stock), або нічого — запису немає
    if v_changes is null then
      return null;
    end if;
    v_id := new.id::text;
  end if;

  insert into public.audit_log (actor_id, actor_kind, action, entity, entity_id, changes)
  values (auth.uid(), public.audit_actor_kind(), lower(tg_op), tg_table_name, v_id, v_changes);
  -- after-тригер: значення не використовується
  return null;
end;
$$;

create trigger audit_products
after insert or update or delete on public.products
for each row execute function public.audit_row_change();

-- stock: кожне замовлення й скасування; для залишків є stock_movements
create trigger audit_product_variants
after insert or update or delete on public.product_variants
for each row execute function public.audit_row_change('stock');

-- Порядок фото: admin_reorder_product_images змінює position кожного фото кольору —
-- до 8 записів на одну перестановку
create trigger audit_product_images
after insert or update or delete on public.product_images
for each row execute function public.audit_row_change();

create trigger audit_brands
after insert or update or delete on public.brands
for each row execute function public.audit_row_change();

create trigger audit_categories
after insert or update or delete on public.categories
for each row execute function public.audit_row_change();

create trigger audit_colors
after insert or update or delete on public.colors
for each row execute function public.audit_row_change();

-- 4. Замовлення: лише статуси, оплата й ТТН — без персональних даних
create function public.audit_order_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_actor uuid := auth.uid();
  v_kind text := public.audit_actor_kind();
begin
  if tg_op = 'INSERT' then
    -- create_order викликає сервер сервісним ключем, тож auth.uid() тут порожній.
    -- Автор — власник замовлення; без власника — гість
    insert into public.audit_log (actor_id, actor_kind, action, entity, entity_id, changes)
    values (
      new.user_id,
      case when new.user_id is null then 'guest' else 'customer' end,
      'order_created',
      'orders',
      new.id::text,
      jsonb_build_object(
        'status', new.status,
        'total_amount', new.total_amount,
        'payment_method', new.payment_method
      )
    );
    return null;
  end if;

  -- update: окремий запис на кожну зміну, яка нас цікавить. Решта колонок (payment_attempts,
  -- liqpay_payment_id, …) змінюється без запису
  if new.status is distinct from old.status then
    insert into public.audit_log (actor_id, actor_kind, action, entity, entity_id, changes)
    values (v_actor, v_kind, 'status_changed', 'orders', new.id::text,
      jsonb_build_object('old', old.status, 'new', new.status));
  end if;

  if new.liqpay_status is distinct from old.liqpay_status then
    insert into public.audit_log (actor_id, actor_kind, action, entity, entity_id, changes)
    values (v_actor, v_kind, 'payment_status_changed', 'orders', new.id::text,
      jsonb_build_object('old', old.liqpay_status, 'new', new.liqpay_status));
  end if;

  if new.np_ttn is distinct from old.np_ttn then
    insert into public.audit_log (actor_id, actor_kind, action, entity, entity_id, changes)
    values (v_actor, v_kind, 'ttn_changed', 'orders', new.id::text,
      jsonb_build_object('old', old.np_ttn, 'new', new.np_ttn));
  end if;

  return null;
end;
$$;

-- Видалення замовлень у застосунку немає, тож лише insert і update
create trigger audit_orders
after insert or update on public.orders
for each row execute function public.audit_order_change();

-- 5. Профіль: назви змінених полів без значень; role — зі значеннями, це подія безпеки.
-- Створення профілю (handle_new_user при реєстрації) не журналюємо тут — реєстрацію
-- запише код окремим комітом
create function public.audit_profile_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old jsonb := to_jsonb(old);
  v_new jsonb := to_jsonb(new);
  v_fields text[];
  v_changes jsonb;
begin
  select array_agg(key order by key)
  into v_fields
  from jsonb_each(v_new)
  where value is distinct from v_old -> key;

  if v_fields is null then
    return null;
  end if;

  -- {"fields": ["full_name", "phone"]}, а для ролі ще {"role": {"old": …, "new": …}}
  v_changes := jsonb_build_object('fields', to_jsonb(v_fields));
  if 'role' = any(v_fields) then
    v_changes := v_changes || jsonb_build_object(
      'role', jsonb_build_object('old', old.role, 'new', new.role)
    );
  end if;

  insert into public.audit_log (actor_id, actor_kind, action, entity, entity_id, changes)
  values (auth.uid(), public.audit_actor_kind(), 'profile_updated', 'profiles', new.id::text, v_changes);
  return null;
end;
$$;

create trigger audit_profiles
after update on public.profiles
for each row execute function public.audit_profile_change();

-- 6. Права на функції. Тригерну функцію напряму не викликати, але зайвих прав не лишаємо;
-- audit_actor_kind інакше була б доступна через PostgREST (/rpc/audit_actor_kind)
revoke execute on function public.audit_actor_kind() from public, anon, authenticated;
revoke execute on function public.audit_row_change() from public, anon, authenticated;
revoke execute on function public.audit_order_change() from public, anon, authenticated;
revoke execute on function public.audit_profile_change() from public, anon, authenticated;

commit;
