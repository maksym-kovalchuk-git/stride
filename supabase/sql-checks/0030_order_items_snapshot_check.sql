-- Перевірка 0030 (знімок позиції замовлення). Запускати цілком у SQL Editor після 0030.
-- Транзакція з rollback — дані не змінюються: тестове замовлення, списаний залишок,
-- перейменування й приховування товару відкотяться. Перша невдала перевірка зупиняє скрипт.
-- Успіх — 'order_items snapshot: усі перевірки пройшли'
begin;

select set_config('test.customer',
  (select id::text from public.profiles where role = 'customer' order by created_at limit 1), true);

-- 1–2. Колонки й заповнення наявних позицій
do $$
declare
  v_bad text;
  v_renamed int;
begin
  if current_setting('test.customer', true) is null then
    raise exception 'Потрібен покупець у profiles';
  end if;

  -- 1. Три колонки, not null, розмір — того ж типу, що в product_variants
  select string_agg(column_name || ' ' || data_type || ' null=' || is_nullable, ', ') into v_bad
  from information_schema.columns
  where table_schema = 'public' and table_name = 'order_items'
    and column_name in ('product_name', 'color_name', 'size')
    and not (
      is_nullable = 'NO'
      and (
        (column_name in ('product_name', 'color_name') and data_type = 'text')
        or (column_name = 'size' and data_type = 'numeric' and numeric_precision = 3 and numeric_scale = 1)
      )
    );
  if v_bad is not null then
    raise exception '1. Колонки знімка не такі, як треба: %', v_bad;
  end if;
  if (select count(*) from information_schema.columns
      where table_schema = 'public' and table_name = 'order_items'
        and column_name in ('product_name', 'color_name', 'size')) <> 3 then
    raise exception '1. Бракує колонок знімка';
  end if;

  -- 2. Розмір у знімку = розмір варіанта (варіант незмінний з 0020 — розбіжність означала б помилку)
  select string_agg(oi.id::text, ', ') into v_bad
  from public.order_items oi
  join public.product_variants v on v.id = oi.variant_id
  where oi.size <> v.size;
  if v_bad is not null then
    raise exception '2. Розмір у знімку не збігається з варіантом: %', v_bad;
  end if;

  -- Назви можуть легітимно відрізнятися, якщо товар чи колір перейменували вже після 0030 —
  -- тож лише повідомлення. Одразу після міграції має бути 0
  select count(*) into v_renamed
  from public.order_items oi
  join public.product_variants v on v.id = oi.variant_id
  join public.products p on p.id = v.product_id
  join public.colors c on c.id = v.color_id
  where oi.product_name <> p.name or oi.color_name <> c.name;
  raise notice '2. Позицій, де назва в знімку відрізняється від поточної: % (одразу після 0030 — 0)', v_renamed;
end $$;

-- 3–4. create_order пише знімок, і перейменування його не змінює
do $$
declare
  v_variant record;
  v_order_id uuid;
  v_item record;
begin
  -- Варіант у наявності з активного товару
  select v.id, v.size, v.product_id, v.color_id, p.name as product_name, c.name as color_name,
         coalesce(v.price_override, p.base_price) as price
  into v_variant
  from public.product_variants v
  join public.products p on p.id = v.product_id
  join public.colors c on c.id = v.color_id
  where p.is_active and v.stock > 0
  order by v.id
  limit 1;
  if not found then
    raise exception 'Немає варіанта в наявності з активного товару — нема з чого створити замовлення';
  end if;

  select o.order_id into v_order_id
  from public.create_order(
    current_setting('test.customer')::uuid, gen_random_uuid(),
    jsonb_build_array(jsonb_build_object('variant_id', v_variant.id, 'quantity', 1)), 10,
    'after_delivery', 'Тест', 'Перевірка', '+380000000000',
    'test-city-ref', 'Київ (тест)', 'test-branch-ref', 'Відділення (тест)'
  ) o;
  perform set_config('test.order_id', v_order_id::text, true);
  perform set_config('test.product_id', v_variant.product_id::text, true);
  perform set_config('test.product_name', v_variant.product_name, true);

  -- 3. Знімок = каталог на момент купівлі
  select * into v_item from public.order_items where order_id = v_order_id;
  if v_item.product_name is distinct from v_variant.product_name
     or v_item.color_name is distinct from v_variant.color_name
     or v_item.size is distinct from v_variant.size
     or v_item.price_at_purchase is distinct from v_variant.price then
    raise exception '3. create_order записав не той знімок: % / % / % / % замість % / % / % / %',
      v_item.product_name, v_item.color_name, v_item.size, v_item.price_at_purchase,
      v_variant.product_name, v_variant.color_name, v_variant.size, v_variant.price;
  end if;

  -- 4. Перейменування товару й кольору не змінює знімок
  update public.products set name = 'Перевірка 0030 нова назва' where id = v_variant.product_id;
  update public.colors set name = 'Перевірка 0030 колір' where id = v_variant.color_id;
  select * into v_item from public.order_items where order_id = v_order_id;
  if v_item.product_name <> v_variant.product_name or v_item.color_name <> v_variant.color_name then
    raise exception '4. Знімок змінився після перейменування: % / %', v_item.product_name, v_item.color_name;
  end if;

  -- Для 5: товар приховано — покупцю RLS його більше не віддає
  update public.products set is_active = false where id = v_variant.product_id;
end $$;

-- 5. Покупець бачить назву купленого навіть у прихованого товару — зі знімка
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.customer'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare
  v_name text;
  v_product_visible boolean;
begin
  select exists (select 1 from public.products where id = current_setting('test.product_id')::uuid)
  into v_product_visible;
  if v_product_visible then
    raise exception '5. Прихований товар видно покупцю — перевірка нічого не доводить';
  end if;

  select product_name into v_name
  from public.order_items where order_id = current_setting('test.order_id')::uuid;
  if v_name is distinct from current_setting('test.product_name') then
    raise exception '5. Покупець бачить назву «%», а купив «%»', v_name, current_setting('test.product_name');
  end if;
end $$;
reset role;

-- 6. Права на create_order не розширились: create or replace зберігає revoke/grant з 0010
do $$
begin
  if has_function_privilege('anon', 'public.create_order(uuid, uuid, jsonb, int, text, text, text, text, text, text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.create_order(uuid, uuid, jsonb, int, text, text, text, text, text, text, text, text)', 'execute') then
    raise exception '6. anon чи authenticated можуть викликати create_order';
  end if;
  if not has_function_privilege('service_role', 'public.create_order(uuid, uuid, jsonb, int, text, text, text, text, text, text, text, text)', 'execute') then
    raise exception '6. service_role не може викликати create_order — оформлення замовлень зламається';
  end if;
end $$;

select 'order_items snapshot: усі перевірки пройшли' as result;

rollback;
