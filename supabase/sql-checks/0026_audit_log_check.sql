-- Тест міграції 0026 (журнал дій). Запускати цілком у SQL Editor після застосування 0026.
-- Усе в одній транзакції з rollback у кінці: дані бази не змінюються.
-- Кожна перевірка — do-блок; перша невдала зупиняє скрипт з поясненням.
-- Успіх — у кінці виводиться 'audit_log: усі перевірки пройшли'.
--
-- Автор дії імітується через request.jwt.claims (з нього читає auth.uid()), роль бази —
-- через set local role. Потрібні хоча б один адмін і один покупець у profiles
begin;

-- Учасники й точка відліку: перевіряємо лише записи, створені цим скриптом
select
  set_config('test.admin', (select id::text from public.profiles where role = 'admin' order by created_at limit 1), true),
  set_config('test.customer', (select id::text from public.profiles where role = 'customer' order by created_at limit 1), true),
  set_config('test.start', (select coalesce(max(id), 0)::text from public.audit_log), true);

do $$
begin
  if current_setting('test.admin', true) is null or current_setting('test.customer', true) is null then
    raise exception 'Потрібні адмін і покупець у profiles';
  end if;
end $$;

-- Допоміжне: записи цього скрипта
create function pg_temp.new_rows()
returns setof public.audit_log
language sql
as $$ select * from public.audit_log where id > current_setting('test.start')::bigint order by id $$;

-- Автор дії: uuid або null (система)
create function pg_temp.act_as(p_user uuid)
returns void
language sql
as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '' else json_build_object('sub', p_user, 'role', 'authenticated')::text end,
    true)
$$;

-- 1. Каталог: insert / update лише змінених полів / no-op без запису / delete — від адміна
select pg_temp.act_as(current_setting('test.admin')::uuid);

insert into public.brands (name, slug) values ('Audit Test Brand', 'audit-test-brand');
update public.brands set name = 'Audit Test Brand 2' where slug = 'audit-test-brand';
-- Та сама назва — нічого не змінилось, запису не має бути
update public.brands set name = 'Audit Test Brand 2' where slug = 'audit-test-brand';
delete from public.brands where slug = 'audit-test-brand';

do $$
declare
  r record;
  n int;
begin
  select count(*) into n from pg_temp.new_rows() where entity = 'brands';
  if n <> 3 then
    raise exception '1. brands: очікувалось 3 записи (insert, update, delete), є %', n;
  end if;

  select * into r from pg_temp.new_rows() where entity = 'brands' and action = 'insert';
  if r.actor_kind <> 'admin' or r.actor_id <> current_setting('test.admin')::uuid then
    raise exception '1. insert: автор % / %, очікувався адмін', r.actor_kind, r.actor_id;
  end if;
  if r.changes ->> 'slug' <> 'audit-test-brand' then
    raise exception '1. insert: у changes немає slug: %', r.changes;
  end if;

  select * into r from pg_temp.new_rows() where entity = 'brands' and action = 'update';
  if r.changes <> jsonb_build_object('name', jsonb_build_object('old', 'Audit Test Brand', 'new', 'Audit Test Brand 2')) then
    raise exception '1. update: очікувалась лише зміна name, є %', r.changes;
  end if;

  select * into r from pg_temp.new_rows() where entity = 'brands' and action = 'delete';
  if r.changes ->> 'name' <> 'Audit Test Brand 2' then
    raise exception '1. delete: у changes немає видаленого рядка: %', r.changes;
  end if;
end $$;

-- 2. Варіант: зміна лише stock (як create_order від системи) — без запису;
-- зміна price_override від адміна — запис лише з price_override, без stock
select set_config('test.variant', (select id::text from public.product_variants order by id limit 1), true);

select pg_temp.act_as(null);
update public.product_variants set stock = stock + 1 where id = current_setting('test.variant')::uuid;

select pg_temp.act_as(current_setting('test.admin')::uuid);
update public.product_variants
set price_override = coalesce(price_override, 0) + 1, stock = stock + 1
where id = current_setting('test.variant')::uuid;

do $$
declare
  r record;
  n int;
begin
  select count(*) into n from pg_temp.new_rows() where entity = 'product_variants';
  if n <> 1 then
    raise exception '2. variants: очікувався 1 запис (stock не журналюється), є %', n;
  end if;
  select * into r from pg_temp.new_rows() where entity = 'product_variants';
  if r.changes ? 'stock' or not r.changes ? 'price_override' then
    raise exception '2. variants: очікувалась лише зміна price_override, є %', r.changes;
  end if;
end $$;

-- 3. Замовлення: створення (покупець і гість) — автор з user_id, без персональних даних;
-- статус, оплата й ТТН від системи — окремі записи; зміна іншої колонки — без запису
select pg_temp.act_as(null);

insert into public.orders (user_id, total_amount, payment_method)
values (current_setting('test.customer')::uuid, 1234.50, 'card_online')
returning set_config('test.order', id::text, true);

insert into public.orders (user_id, total_amount, payment_method)
values (null, 99, 'after_delivery')
returning set_config('test.guest_order', id::text, true);

update public.orders set status = 'paid', liqpay_status = 'success' where id = current_setting('test.order')::uuid;
update public.orders set np_ttn = '20450000000000' where id = current_setting('test.order')::uuid;
update public.orders set payment_attempts = payment_attempts + 1 where id = current_setting('test.order')::uuid;

-- Зміна статусу адміном
select pg_temp.act_as(current_setting('test.admin')::uuid);
update public.orders set status = 'processing' where id = current_setting('test.order')::uuid;

do $$
declare
  r record;
  n int;
begin
  select * into r from pg_temp.new_rows()
  where action = 'order_created' and entity_id = current_setting('test.order');
  if r.actor_kind <> 'customer' or r.actor_id <> current_setting('test.customer')::uuid then
    raise exception '3. order_created: автор % / %, очікувався покупець', r.actor_kind, r.actor_id;
  end if;
  if r.changes <> jsonb_build_object('status', 'pending', 'total_amount', 1234.50, 'payment_method', 'card_online') then
    raise exception '3. order_created: зайве чи бракує в changes: %', r.changes;
  end if;

  select * into r from pg_temp.new_rows()
  where action = 'order_created' and entity_id = current_setting('test.guest_order');
  if r.actor_kind <> 'guest' or r.actor_id is not null then
    raise exception '3. order_created (гість): автор % / %', r.actor_kind, r.actor_id;
  end if;

  select count(*) into n from pg_temp.new_rows() where entity = 'orders' and entity_id = current_setting('test.order');
  -- order_created, status (paid), payment_status, ttn, status (processing); payment_attempts — без запису
  if n <> 5 then
    raise exception '3. orders: очікувалось 5 записів, є %', n;
  end if;

  select * into r from pg_temp.new_rows() where action = 'status_changed' and changes ->> 'new' = 'paid';
  if r.actor_kind <> 'system' or r.actor_id is not null or r.changes ->> 'old' <> 'pending' then
    raise exception '3. status_changed (paid): % / % / %', r.actor_kind, r.actor_id, r.changes;
  end if;

  select * into r from pg_temp.new_rows() where action = 'payment_status_changed';
  if r.actor_kind <> 'system' or r.changes ->> 'new' <> 'success' then
    raise exception '3. payment_status_changed: % / %', r.actor_kind, r.changes;
  end if;

  select * into r from pg_temp.new_rows() where action = 'ttn_changed';
  if r.changes <> jsonb_build_object('old', null, 'new', '20450000000000') then
    raise exception '3. ttn_changed: %', r.changes;
  end if;

  select * into r from pg_temp.new_rows() where action = 'status_changed' and changes ->> 'new' = 'processing';
  if r.actor_kind <> 'admin' or r.actor_id <> current_setting('test.admin')::uuid then
    raise exception '3. status_changed (processing): автор % / %, очікувався адмін', r.actor_kind, r.actor_id;
  end if;
end $$;

-- 4. Профіль: покупець змінює phone — лише назва поля, без значення;
-- зміна ролі (від системи, як у SQL Editor) — зі значеннями
select pg_temp.act_as(current_setting('test.customer')::uuid);
update public.profiles set phone = '+380000000000' where id = current_setting('test.customer')::uuid;

select pg_temp.act_as(null);
update public.profiles set role = 'admin' where id = current_setting('test.customer')::uuid;

do $$
declare
  r record;
begin
  select * into r from pg_temp.new_rows()
  where action = 'profile_updated' and not changes ? 'role';
  if r.actor_kind <> 'customer' or r.changes <> jsonb_build_object('fields', jsonb_build_array('phone')) then
    raise exception '4. profile (phone): % / %', r.actor_kind, r.changes;
  end if;
  if r.changes::text like '%380000000000%' then
    raise exception '4. profile: телефон потрапив у журнал';
  end if;

  select * into r from pg_temp.new_rows()
  where action = 'profile_updated' and changes ? 'role';
  if r.actor_kind <> 'system'
    or r.changes -> 'role' <> jsonb_build_object('old', 'customer', 'new', 'admin') then
    raise exception '4. profile (role): % / %', r.actor_kind, r.changes;
  end if;
end $$;

-- 5. Права: покупець журнал не бачить і писати не може; адмін бачить; функції не викликати
select pg_temp.act_as(current_setting('test.customer')::uuid);
-- Роль із прикладу 4 — повертаємо, інакше покупець уже адмін
reset role;
update public.profiles set role = 'customer' where id = current_setting('test.customer')::uuid;

set local role authenticated;
do $$
declare
  n int;
begin
  select count(*) into n from public.audit_log;
  if n <> 0 then
    raise exception '5. покупець бачить % записів журналу', n;
  end if;

  begin
    insert into public.audit_log (actor_kind, action, entity) values ('admin', 'fake', 'orders');
    raise exception '5. покупець зміг записати в журнал';
  exception when insufficient_privilege then
    null; -- очікувано: 42501
  end;

  begin
    perform public.audit_actor_kind();
    raise exception '5. покупець зміг викликати audit_actor_kind()';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select pg_temp.act_as(current_setting('test.admin')::uuid);
set local role authenticated;
do $$
declare
  n int;
begin
  select count(*) into n from public.audit_log where id > current_setting('test.start')::bigint;
  if n = 0 then
    raise exception '5. адмін не бачить журналу';
  end if;

  begin
    update public.audit_log set action = 'tampered' where id > current_setting('test.start')::bigint;
    raise exception '5. адмін зміг змінити журнал';
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
select 'audit_log: усі перевірки пройшли' as result;

rollback;
