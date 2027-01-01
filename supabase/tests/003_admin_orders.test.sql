-- Зміна статусів адміном: хто має право, дозволені переходи, ТТН, крок назад, скасування, журнал.
-- Дані створює сам тест, наприкінці rollback: база може бути порожньою
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

-- === Дані (від власника, RLS не діє) ===
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'anna@test.local'),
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

-- Створює замовлення Анни і запам'ятовує його id під коротким іменем
create function pg_temp.make_order(p_name text, p_method text, p_quantity int)
returns void
language sql as $$
  select set_config('test.' || p_name, o.order_id::text, true)
  from public.create_order(
    '00000000-0000-0000-0000-00000000000a', gen_random_uuid(),
    jsonb_build_array(jsonb_build_object(
      'variant_id', '50000000-0000-0000-0000-000000000001', 'quantity', p_quantity)),
    10, p_method, 'Тест', 'Тестовий', '+380501234567',
    'city-ref', 'Київ', 'branch-ref', 'Відділення 1'
  ) o;
$$;

-- id замовлення за коротким іменем
create function pg_temp.oid_of(p_name text)
returns uuid
language sql as $$ select current_setting('test.' || p_name)::uuid $$;

-- Зміна статусу за коротким іменем. Виконується від імені поточної ролі
create function pg_temp.set_status(
  p_name text, p_status text, p_ttn text default null, p_reason text default null
)
returns text
language sql as $$
  select public.admin_set_order_status(pg_temp.oid_of(p_name), p_status, p_ttn, p_reason);
$$;

-- cod  — накладений платіж, processing, 2 пари
-- card — оплачено карткою, paid, 1 пара
-- wait — картка, ще не оплачено, pending, 1 пара
-- Склад після цього: 10 − 2 − 1 − 1 = 6
do $$
begin
  perform pg_temp.make_order('cod', 'after_delivery', 2);
  perform pg_temp.make_order('card', 'card_online', 1);
  perform pg_temp.make_order('wait', 'card_online', 1);
end;
$$;
update public.orders set status = 'paid' where id = pg_temp.oid_of('card');

-- === 1. Хто має право ===
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select pg_temp.set_status('cod', 'shipped', '20450000000001') $$,
  '42501', null, 'гість не викликає функцію'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}';
select throws_ok(
  $$ select pg_temp.set_status('cod', 'cancelled') $$,
  'P0001', 'not_admin', 'покупець не змінює статус навіть власного замовлення'
);

-- Далі все від імені адміна
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';

-- === 2. Уперед: переходи й ТТН ===
-- 3. Адмін не позначає неоплачене оплаченим: paid ставить лише оплата через LiqPay
select throws_ok(
  $$ select pg_temp.set_status('wait', 'paid') $$,
  'P0001', 'invalid_transition', 'адмін не робить неоплачене замовлення оплаченим'
);

-- 4. Через крок не перестрибнути: paid → shipped без збирання, навіть з ТТН
select throws_ok(
  $$ select pg_temp.set_status('card', 'shipped', '20450000000002') $$,
  'P0001', 'invalid_transition', 'paid одразу в shipped — заборонено'
);

-- 5. Замовлення немає — окрема помилка, а не мовчазне «нічого не змінилось».
-- Обгортка тут не підійде: їй потрібне коротке ім'я, а такого замовлення немає
select throws_ok(
  $$ select public.admin_set_order_status('00000000-0000-0000-0000-000000000099'::uuid, 'shipped') $$,
  'P0001', 'order_not_found', 'неіснуюче замовлення — order_not_found'
);

-- 6. ТТН з самих пробілів — це відсутність ТТН, а не номер
select throws_ok(
  $$ select pg_temp.set_status('cod', 'shipped', '   ') $$,
  'P0001', 'ttn_required', 'ТТН з пробілів — ttn_required'
);

-- 7. Формат ТТН (14 цифр) тримає обмеження таблиці orders_np_ttn_format, тож код 23514,
-- а текст — повідомлення Postgres, його не перевіряємо
select throws_ok(
  $$ select pg_temp.set_status('cod', 'shipped', '123') $$,
  '23514', null, 'ТТН не з 14 цифр — відхиляє обмеження таблиці'
);

-- 8. Правильна ТТН — відправлено
select is(
  pg_temp.set_status('cod', 'shipped', '20450000000001'),
  'shipped',
  'processing → shipped з ТТН'
);

-- 9. Оплачене карткою — у збирання
select is(pg_temp.set_status('card', 'processing'), 'processing', 'paid → processing');

-- 10. Одна накладна — одне замовлення: ТТН від cod у card відхиляє унікальний індекс
select throws_ok(
  $$ select pg_temp.set_status('card', 'shipped', '20450000000001') $$,
  '23505', null, 'ТТН, що вже є в іншому замовленні, — 23505'
);

-- 11. Отримано
select is(pg_temp.set_status('cod', 'delivered'), 'delivered', 'shipped → delivered');

-- 12. Доставлене не скасувати: товар уже в покупця, повернення — окремий процес
select throws_ok(
  $$ select pg_temp.set_status('cod', 'cancelled') $$,
  'P0001', 'invalid_transition', 'delivered → cancelled — заборонено'
);

-- === 3. Крок назад ===
-- 13. Крок назад лише з причиною: у журналі видно не лише «що», а й «чому»
select throws_ok(
  $$ select pg_temp.set_status('cod', 'shipped') $$,
  'P0001', 'reason_required', 'крок назад без причини — reason_required'
);

-- 14. Зразок «дія, потім перевірка результату»: дію — в do, щоб вона не виводила рядок у TAP
do $$
begin
  perform pg_temp.set_status('cod', 'shipped', null, 'Помилково натиснули');
end;
$$;
select results_eq(
  $$ select status, np_ttn from public.orders where id = pg_temp.oid_of('cod') $$,
  $$ values ('shipped'::text, '20450000000001'::text) $$,
  'delivered → shipped: ТТН лишається'
);

-- 15. shipped → processing: посилку не передано, старий номер більше нічого не доводить
do $$
begin
  perform pg_temp.set_status('cod', 'processing', null, 'Посилку не забрали');
end;
$$;
select results_eq(
  $$ select status, np_ttn from public.orders where id = pg_temp.oid_of('cod') $$,
  $$ values ('processing'::text, null::text) $$,
  'shipped → processing: ТТН очищено'
);

-- 16. Назад у paid — лише для картки: накладений платіж ніколи не був оплачений,
-- і paid позначив би неоплачене оплаченим
select throws_ok(
  $$ select pg_temp.set_status('cod', 'paid', null, 'Спроба') $$,
  'P0001', 'invalid_transition', 'накладений платіж не повертається в paid'
);

-- 17. Оплачене карткою — можна повернути в paid
select is(
  pg_temp.set_status('card', 'paid', null, 'Ще не почали збирати'),
  'paid',
  'картка: processing → paid з причиною'
);

-- === 4. Скасування ===
-- 18. Скасування повертає товар на склад: 6 + 1 пара card = 7
do $$
begin
  perform pg_temp.set_status('card', 'cancelled');
end;
$$;
select is(
  (select stock from public.product_variants where sku = 'TEST-42'),
  7,
  'скасування повернуло пару на склад'
);

-- 19. Скасування незворотне: товар уже повернувся на склад, і його могли купити
select throws_ok(
  $$ select pg_temp.set_status('card', 'processing') $$,
  'P0001', 'invalid_transition', 'скасоване не відновлюється'
);

-- === 5. Журнал ===
-- 20. Історія cod: лише успішні переходи (№8, №11, №14, №15), відхилені не записуються.
-- Причина — лише в кроків назад
select results_eq(
  $$ select from_status, to_status, reason
     from public.order_status_history
     where order_id = pg_temp.oid_of('cod')
     order by id $$,
  $$ values ('processing'::text, 'shipped'::text, null::text),
            ('shipped'::text, 'delivered'::text, null::text),
            ('delivered'::text, 'shipped'::text, 'Помилково натиснули'::text),
            ('shipped'::text, 'processing'::text, 'Посилку не забрали'::text) $$,
  'історія cod: звідки, куди, причина — по порядку'
);

-- 21. Кожен запис історії тестових замовлень зробив адмін: changed_by = auth.uid() з його сесії.
-- Лише тестові замовлення — реальні дані в базі на перевірку не впливають
select is_empty(
  $$ select id from public.order_status_history
     where order_id in (pg_temp.oid_of('cod'), pg_temp.oid_of('card'), pg_temp.oid_of('wait'))
       and changed_by is distinct from '00000000-0000-0000-0000-00000000000c' $$,
  'усі записи історії зробив адмін'
);

reset role;

select * from finish();
rollback;
