-- RLS замовлень: покупець бачить лише своє, гість — нічого, адмін — усе.
-- Дані створює сам тест, наприкінці rollback: база може бути порожньою
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- === Дані (від власника, RLS не діє) ===
-- Профілі створює тригер на auth.users (0001)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'bohdan@test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'admin@test.local');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000c';

insert into public.brands (id, name, slug) values
  ('10000000-0000-0000-0000-000000000001', 'Test Brand', 'test-brand');
insert into public.categories (id, name, slug) values
  ('20000000-0000-0000-0000-000000000001', 'Test Category', 'test-category');
insert into public.colors (id, name, slug) values
  ('30000000-0000-0000-0000-000000000001', 'Test Black', 'test-black');
insert into public.products (id, name, slug, base_price, brand_id, category_id, is_active) values
  ('40000000-0000-0000-0000-000000000001', 'Test Runner', 'test-runner', 2000,
   '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', true);
insert into public.product_variants (id, product_id, color_id, size, sku, stock) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 42, 'TEST-42', 10);

-- По одному замовленню Анні та Богдану — справжньою функцією, а не insert у таблиці
do $$
begin
  perform public.create_order(
    u.id, gen_random_uuid(),
    '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":1}]',
    10, 'after_delivery', 'Тест', 'Тестовий', '+380501234567',
    'city-ref', 'Київ', 'branch-ref', 'Відділення 1'
  )
  from auth.users u
  where u.email in ('anna@test.local', 'bohdan@test.local');
end;
$$;

-- === Анна ===
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';

select is((select count(*) from public.orders), 1::bigint, 'покупець бачить одне замовлення');
select is_empty(
  $$ select id from public.orders where user_id is distinct from '00000000-0000-0000-0000-00000000000a' $$,
  'і серед них немає чужих'
);
select is((select count(*) from public.order_items), 1::bigint, 'покупець бачить лише свої позиції');
select is((select count(*) from public.addresses), 1::bigint, 'покупець бачить лише свою адресу');
select is((select count(*) from public.profiles), 1::bigint, 'покупець бачить лише свій профіль');

select throws_ok(
  $$ update public.orders set status = 'delivered' $$,
  '42501', null, 'покупець не змінює статус замовлення'
);
select throws_ok(
  $$ insert into public.orders (user_id, total_amount) values ('00000000-0000-0000-0000-00000000000a', 1) $$,
  '42501', null, 'покупець не створює замовлення в обхід create_order'
);
select throws_ok(
  $$ update public.profiles set role = 'admin' $$,
  '42501', null, 'покупець не робить себе адміном'
);

-- === Гість ===
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

-- Не порожньо, а відмова: у anon немає навіть права select (0031)
select throws_ok('select id from public.orders', '42501', null, 'гість не читає замовлень');
select throws_ok('select id from public.addresses', '42501', null, 'гість не читає адрес');

-- === Адмін ===
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';

select is((select count(*) from public.orders), 2::bigint, 'адмін бачить усі замовлення');
select throws_ok(
  $$ update public.orders set status = 'delivered' $$,
  '42501', null, 'адмін теж змінює статус лише через функцію'
);

select * from finish();
rollback;