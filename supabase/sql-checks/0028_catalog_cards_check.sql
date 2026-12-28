-- Перевірка 0028 (view catalog_cards). Запускати цілком у SQL Editor після 0028.
-- Транзакція з rollback — дані не змінюються. Перша невдала перевірка зупиняє скрипт.
-- Успіх — 'catalog_cards: усі перевірки пройшли'.
--
-- Значення view звіряються з тими самими даними, порахованими напряму з таблиць,
-- тож скрипт не залежить від конкретних товарів у базі
begin;

select
  set_config('test.admin', (select id::text from public.profiles where role = 'admin' order by created_at limit 1), true),
  set_config('test.customer', (select id::text from public.profiles where role = 'customer' order by created_at limit 1), true);

-- 0. Передумова: товари без бренду чи категорії випали б з каталогу мовчки
do $$
declare
  v_names text;
begin
  if current_setting('test.admin', true) is null or current_setting('test.customer', true) is null then
    raise exception 'Потрібні адмін і покупець у profiles';
  end if;

  select string_agg(name, ', ') into v_names
  from public.products where brand_id is null or category_id is null;
  if v_names is not null then
    raise exception '0. Товари без бренду чи категорії не потраплять у каталог: %', v_names;
  end if;
end $$;

-- 1–4. Від власника (без RLS): картки й значення; наприкінці — один товар ховаємо для 5–7
do $$
declare
  v_expected int;
  v_actual int;
  v_bad text;
begin
  -- 1. Рівно одна картка на кожну пару «товар + колір» з варіантів
  select count(*) into v_expected
  from (select distinct product_id, color_id from public.product_variants) pairs;
  select count(*) into v_actual from public.catalog_cards;
  if v_actual <> v_expected then
    raise exception '1. Карток %, а пар «товар + колір» %', v_actual, v_expected;
  end if;

  select string_agg(product_name || ' / ' || color_name, ', ') into v_bad
  from (
    select product_name, color_name from public.catalog_cards
    group by product_id, color_id, product_name, color_name having count(*) > 1
  ) dup;
  if v_bad is not null then
    raise exception '1. Дублікати карток: %', v_bad;
  end if;

  -- 2. Ціна, розміри й наявність — як напряму з варіантів
  select string_agg(cc.product_name || ' / ' || cc.color_name, ', ') into v_bad
  from public.catalog_cards cc
  join lateral (
    select
      min(coalesce(v.price_override, p.base_price)) as min_price,
      coalesce(array_agg(v.size order by v.size) filter (where v.stock > 0), '{}') as sizes,
      bool_or(v.stock > 0) as in_stock
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.product_id = cc.product_id and v.color_id = cc.color_id
  ) d on true
  -- is distinct from, а не <>: з NULL <> дав би NULL, і розбіжність пройшла б непоміченою
  where cc.min_price is distinct from d.min_price
     or cc.sizes_in_stock is distinct from d.sizes
     or cc.in_stock is distinct from d.in_stock
     -- in_stock і sizes_in_stock узгоджені
     or cc.in_stock is distinct from (cardinality(cc.sizes_in_stock) > 0);
  if v_bad is not null then
    raise exception '2. Ціна, розміри чи наявність не збігаються з варіантами: %', v_bad;
  end if;

  -- 3. Прев'ю — фото цього кольору на позиції 0, або null, якщо фото немає
  select string_agg(cc.product_name || ' / ' || cc.color_name, ', ') into v_bad
  from public.catalog_cards cc
  where cc.cover_path is distinct from (
    select i.storage_path from public.product_images i
    where i.product_id = cc.product_id and i.color_id = cc.color_id
    order by i.position limit 1
  );
  if v_bad is not null then
    raise exception '3. cover_path не перше фото кольору: %', v_bad;
  end if;

  -- 4. Фільтр розміру: картка з 42 у sizes_in_stock ⇔ є варіант 42 цього кольору в наявності
  select string_agg(cc.product_name || ' / ' || cc.color_name, ', ') into v_bad
  from public.catalog_cards cc
  where (cc.sizes_in_stock @> array[42::numeric]) <> exists (
    select 1 from public.product_variants v
    where v.product_id = cc.product_id and v.color_id = cc.color_id and v.size = 42 and v.stock > 0
  );
  if v_bad is not null then
    raise exception '4. Фільтр розміру 42 розходиться з варіантами: %', v_bad;
  end if;

  -- Для перевірок 5–7 потрібен хоча б один прихований товар з варіантами, інакше вони нічого
  -- не доводять. Ховаємо один активний — rollback у кінці його поверне
  update public.products set is_active = false
  where id = (select product_id from public.catalog_cards where is_active order by product_id limit 1);

  -- Скільки прихованих карток бачить власник — адмін має бачити стільки ж
  perform set_config('test.hidden_total',
    (select count(*)::text from public.catalog_cards where is_active is not true), true);
  if current_setting('test.hidden_total')::int = 0 then
    raise exception 'Немає активних товарів з варіантами — нема чого ховати для перевірок 5–7';
  end if;
end $$;

-- 5. Покупець: лише активні (security_invoker → RLS products)
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.customer'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare
  v_hidden int;
begin
  select count(*) into v_hidden from public.catalog_cards where is_active is not true;
  if v_hidden <> 0 then
    raise exception '5. Покупець бачить % прихованих карток', v_hidden;
  end if;
end $$;
reset role;

-- 6. Гість: лише активні
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
declare
  v_hidden int;
  v_total int;
begin
  select count(*) filter (where is_active is not true), count(*) into v_hidden, v_total from public.catalog_cards;
  if v_hidden <> 0 then
    raise exception '6. Гість бачить % прихованих карток', v_hidden;
  end if;
  if v_total = 0 then
    raise exception '6. Гість не бачить жодної картки — бракує grant select для anon?';
  end if;
end $$;
reset role;

-- 7. Адмін бачить і приховані — тому код фільтрує is_active явно
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.admin'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare
  v_hidden int;
begin
  select count(*) into v_hidden from public.catalog_cards where is_active is not true;
  -- hidden_total > 0 гарантує крок перед перевіркою 5
  if v_hidden <> current_setting('test.hidden_total')::int then
    raise exception '7. Адмін бачить % прихованих карток, а є %', v_hidden, current_setting('test.hidden_total');
  end if;
end $$;
reset role;

select 'catalog_cards: усі перевірки пройшли' as result;

rollback;
