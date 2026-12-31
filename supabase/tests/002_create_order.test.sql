-- create_order: сума з бази, списання складу, повтор запиту, відмови, знімок позиції.
-- Дані створює сам тест, наприкінці rollback: база може бути порожньою
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- === Дані (від власника, RLS не діє) ===
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'bohdan@test.local');

insert into public.brands (id, name, slug) values
  ('10000000-0000-0000-0000-000000000001', 'Test Brand', 'test-brand');
insert into public.categories (id, name, slug) values
  ('20000000-0000-0000-0000-000000000001', 'Test Category', 'test-category');
insert into public.colors (id, name, slug) values
  ('30000000-0000-0000-0000-000000000001', 'Test Black', 'test-black');
insert into public.products (id, name, slug, base_price, brand_id, category_id, is_active) values
  ('40000000-0000-0000-0000-000000000001', 'Test Runner', 'test-runner', 2000,
   '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', true),
  ('40000000-0000-0000-0000-000000000002', 'Hidden Runner', 'hidden-runner', 2000,
   '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', false);
-- …01: звичайна ціна 2000; …02: своя ціна 1500; …03: прихований товар
insert into public.product_variants (id, product_id, color_id, size, sku, stock, price_override) values
  ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 42, 'TEST-42', 10, null),
  ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001',
   '30000000-0000-0000-0000-000000000001', 43, 'TEST-43', 5, 1500),
  ('50000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002',
   '30000000-0000-0000-0000-000000000001', 42, 'HIDDEN-42', 5, null);

-- Коротка обгортка, щоб не повторювати 12 параметрів. Ліміт на позицію — 10, як у сайту.
-- pg_temp: функція зникає разом із з'єднанням
create function pg_temp.place(
  p_key uuid,
  p_items jsonb,
  p_method text default 'after_delivery',
  p_phone text default '+380501234567',
  p_user uuid default '00000000-0000-0000-0000-00000000000a'
)
returns table (order_id uuid, total_amount numeric, status text)
language sql as $$
  select * from public.create_order(
    p_user, p_key, p_items, 10, p_method, 'Тест', 'Тестовий', p_phone,
    'city-ref', 'Київ', 'branch-ref', 'Відділення 1'
  );
$$;

-- === 1. Успішне замовлення ===
-- Ключ k1. "price": 1 — спроба клієнта підсунути свою ціну
create temp table first_order as
select * from pg_temp.place(
  '60000000-0000-0000-0000-000000000001',
  '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":2,"price":1},
    {"variant_id":"50000000-0000-0000-0000-000000000002","quantity":1,"price":1}]'
);

select is((select total_amount from first_order), 5500::numeric, 'сума з бази: 2 × 2000 + 1500, ціну клієнта проігноровано');

-- 2. Накладений платіж не чекає LiqPay — статус ставить функція, а не клієнт
select is((select status from first_order), 'processing', 'накладений платіж — одразу processing');

-- 3. Склад списано рівно на куплене: 10 − 2 і 5 − 1
select results_eq(
  $$ select stock from public.product_variants
     where sku in ('TEST-42', 'TEST-43') order by sku $$,
  $$ values (8), (4) $$,
  'склад зменшився на куплене'
);

-- 4. Знімок позицій (0030): назва, колір, розмір, кількість і ціна на момент купівлі.
-- 43-й — зі своєю ціною 1500, а не base_price
select results_eq(
  $$ select product_name, color_name, size, quantity, price_at_purchase
     from public.order_items
     where order_id = (select order_id from first_order)
     order by size $$,
  $$ values ('Test Runner'::text, 'Test Black'::text, 42::numeric, 2, 2000::numeric),
            ('Test Runner'::text, 'Test Black'::text, 43::numeric, 1, 1500::numeric) $$,
  'позиції: знімок назви, кольору й розміру, кількість і ціна з бази'
);

-- 5. Ключ k2: оплата карткою чекає LiqPay. Це замовлення забирає ще 1 × TEST-42 (для №8 і №11)
create temp table card_order as
select * from pg_temp.place(
  '60000000-0000-0000-0000-000000000002',
  '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":1}]',
  'card_online'
);
select is((select status from card_order), 'pending', 'оплата карткою — pending до відповіді LiqPay');

-- === 2. Повтор запиту ===
-- 6. Той самий ключ і той самий кошик (покупець натиснув «Оформити» двічі чи мережа повторила
-- запит) — те саме замовлення, а не друге
select is(
  (select order_id from pg_temp.place(
     '60000000-0000-0000-0000-000000000001',
     '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":2,"price":1},
       {"variant_id":"50000000-0000-0000-0000-000000000002","quantity":1,"price":1}]')),
  (select order_id from first_order),
  'повтор з тим самим ключем повертає те саме замовлення'
);

-- 7. Повтор не створив нового: у Анни k1 і k2
select is(
  (select count(*) from public.orders where user_id = '00000000-0000-0000-0000-00000000000a'),
  2::bigint,
  'замовлень два: повтор нового не створив'
);

-- 8. Повтор не списав склад удруге: 10 − 2 (k1) − 1 (k2) = 7
select is(
  (select stock from public.product_variants where sku = 'TEST-42'),
  7,
  'повтор не списав склад удруге'
);

-- 9–10. Той самий ключ з іншими даними — конфлікт, а не старе замовлення:
-- інакше покупець думав би, що оформив нове, а чужий ключ відкрив би чуже замовлення
select throws_ok(
  $$ select * from pg_temp.place(
       '60000000-0000-0000-0000-000000000001',
       '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":2},
         {"variant_id":"50000000-0000-0000-0000-000000000002","quantity":1}]',
       p_phone => '+380509999999') $$,
  'P0001', 'idempotency_conflict', 'той самий ключ з іншим телефоном — конфлікт'
);
select throws_ok(
  $$ select * from pg_temp.place(
       '60000000-0000-0000-0000-000000000001',
       '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":2},
         {"variant_id":"50000000-0000-0000-0000-000000000002","quantity":1}]',
       p_user => '00000000-0000-0000-0000-00000000000b') $$,
  'P0001', 'idempotency_conflict', 'той самий ключ від іншого користувача — конфлікт, а не чуже замовлення'
);

-- 11. Скасоване замовлення не воскресає повтором: резерв уже повернуто на склад
do $$
begin
  perform public.cancel_order(
    (select id from public.orders where idempotency_key = '60000000-0000-0000-0000-000000000002')
  );
end;
$$;
select throws_ok(
  $$ select * from pg_temp.place(
       '60000000-0000-0000-0000-000000000002',
       '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":1}]',
       'card_online') $$,
  'P0001', 'order_cancelled', 'повтор скасованого замовлення — order_cancelled'
);

-- === 3. Відмови ===
-- 12. Текст помилки перевіряємо точно, бо на ньому тримаються повідомлення покупцю
select throws_ok(
  $$ select * from pg_temp.place(
       gen_random_uuid(),
       '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":1},
         {"variant_id":"50000000-0000-0000-0000-000000000002","quantity":5}]') $$,
  'P0001', 'out_of_stock', 'другої позиції не вистачає — відмова на все замовлення'
);

-- 13. Прихований товар не купити, навіть знаючи id варіанта
select throws_ok(
  $$ select * from pg_temp.place(
       gen_random_uuid(),
       '[{"variant_id":"50000000-0000-0000-0000-000000000003","quantity":1}]') $$,
  'P0001', 'variant_unavailable', 'прихований товар — variant_unavailable'
);

-- 14. Варіанта немає взагалі
select throws_ok(
  $$ select * from pg_temp.place(
       gen_random_uuid(),
       '[{"variant_id":"50000000-0000-0000-0000-000000000099","quantity":1}]') $$,
  'P0001', 'variant_unavailable', 'неіснуючий варіант — variant_unavailable'
);

-- 15. Від'ємна кількість у stock − q збільшила б склад
select throws_ok(
  $$ select * from pg_temp.place(
       gen_random_uuid(),
       '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":-1}]') $$,
  'P0001', 'invalid_item', 'кількість −1 — invalid_item'
);

-- 16. Ліміт рахується після злиття рядків: кожен рядок (6 і 5) окремо в межах 10,
-- а разом 11 — понад ліміт. Один рядок з 11 перевіряв би лише ліміт на рядок
select throws_ok(
  $$ select * from pg_temp.place(
       gen_random_uuid(),
       '[{"variant_id":"50000000-0000-0000-0000-000000000001","quantity":6},
         {"variant_id":"50000000-0000-0000-0000-000000000001","quantity":5}]') $$,
  'P0001', 'quantity_limit', 'один варіант двома рядками 6 + 5 — ліміт після злиття'
);

-- 17. Відмови нічого не списали, а скасування k2 (№11) повернуло 1 × TEST-42: 7 + 1 = 8
select results_eq(
  $$ select stock from public.product_variants
     where sku in ('TEST-42', 'TEST-43') order by sku $$,
  $$ values (8), (4) $$,
  'після відмов склад той самий, а скасування повернуло резерв'
);

-- === 4. Знімок не змінюється разом з каталогом ===
-- 18. Перейменування товару не переписує старе замовлення: це запис того, що купили
update public.products set name = 'Renamed Runner' where id = '40000000-0000-0000-0000-000000000001';
select is(
  (select product_name from public.order_items
   where order_id = (select order_id from first_order) and size = 42),
  'Test Runner',
  'після перейменування товару в позиції стара назва'
);

-- === 5. Права: функцію викликає лише сервер ===
set local role anon;
select throws_ok(
  $$ select * from public.create_order(null, gen_random_uuid(), '[]', 10, 'after_delivery', '', '', '', '', '', '', '') $$,
  '42501', null, 'гість не викликає create_order напряму'
);
reset role;
set local role authenticated;
select throws_ok(
  $$ select * from public.create_order(null, gen_random_uuid(), '[]', 10, 'after_delivery', '', '', '', '', '', '', '') $$,
  '42501', null, 'покупець не викликає create_order напряму'
);
reset role;

select * from finish();
rollback;
