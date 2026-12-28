-- Перевірка 0029 (max_price у catalog_cards). Запускати цілком у SQL Editor після 0029.
-- Транзакція з rollback — дані не змінюються. Перша невдала перевірка зупиняє скрипт.
-- Успіх — 'catalog_cards max_price: усі перевірки пройшли'.
--
-- Головне тут — 2–4: create or replace view без with скинув би security_invoker мовчки,
-- тож права перевіряємо знову, а не лише нову колонку
begin;

select set_config('test.customer',
  (select id::text from public.profiles where role = 'customer' order by created_at limit 1), true);

-- 1–2. Від власника: max_price рахується, security_invoker на місці
do $$
declare
  v_bad text;
  v_options text[];
begin
  if current_setting('test.customer', true) is null then
    raise exception 'Потрібен покупець у profiles';
  end if;

  -- 1. max_price — як напряму з варіантів; min_price <= max_price; max_price — остання колонка
  select string_agg(cc.product_name || ' / ' || cc.color_name, ', ') into v_bad
  from public.catalog_cards cc
  join lateral (
    select max(coalesce(v.price_override, p.base_price)) as max_price
    from public.product_variants v
    join public.products p on p.id = v.product_id
    where v.product_id = cc.product_id and v.color_id = cc.color_id
  ) d on true
  where cc.max_price is distinct from d.max_price
     or cc.min_price > cc.max_price;
  if v_bad is not null then
    raise exception '1. max_price не збігається з варіантами: %', v_bad;
  end if;

  if (
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'catalog_cards'
    order by ordinal_position desc limit 1
  ) <> 'max_price' then
    raise exception '1. max_price не остання колонка view';
  end if;

  -- 2. security_invoker зберігся
  select c.reloptions into v_options
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'catalog_cards';
  if v_options is null or not ('security_invoker=true' = any(v_options)) then
    raise exception '2. У catalog_cards немає security_invoker=true, опції: %', v_options;
  end if;

  -- Для 3–4 потрібен хоча б один прихований товар з варіантами, інакше «0 прихованих»
  -- нічого не доводить. Ховаємо один активний — rollback у кінці його поверне
  update public.products set is_active = false
  where id = (select product_id from public.catalog_cards where is_active order by product_id limit 1);
  if not found then
    raise exception 'Немає активних товарів з варіантами — нема чого ховати для перевірок 3–4';
  end if;
end $$;

-- 3. Покупець не бачить прихованих (RLS products через security_invoker)
select set_config('request.jwt.claims',
  json_build_object('sub', current_setting('test.customer'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$
declare
  v_hidden int;
begin
  select count(*) filter (where is_active is not true) into v_hidden from public.catalog_cards;
  if v_hidden <> 0 then
    raise exception '3. Покупець бачить % прихованих карток', v_hidden;
  end if;
end $$;
reset role;

-- 4. Гість теж; і grant select з 0028 на місці — гість узагалі бачить картки
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
declare
  v_hidden int;
  v_total int;
begin
  select count(*) filter (where is_active is not true), count(*) into v_hidden, v_total from public.catalog_cards;
  if v_hidden <> 0 then
    raise exception '4. Гість бачить % прихованих карток', v_hidden;
  end if;
  if v_total = 0 then
    raise exception '4. Гість не бачить жодної картки — бракує grant select для anon?';
  end if;
end $$;
reset role;

select 'catalog_cards max_price: усі перевірки пройшли' as result;

rollback;
