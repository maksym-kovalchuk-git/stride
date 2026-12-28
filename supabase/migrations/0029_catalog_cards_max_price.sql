-- max_price у картках: «від 2 499» показуємо лише тоді, коли розміри кольору мають різну ціну.
-- create or replace view дозволяє лише додавати колонки в кінець, тож max_price — останньою.
-- with (security_invoker = true) — обов'язково ще раз: create or replace замінює й опції view,
-- і без with він мовчки став би читати таблиці з правами власника — RLS товарів перестав би
-- діяти, і покупці побачили б приховані товари. grant select з 0028 зберігається сам.
-- Решта колонок — як у 0028, у тому самому порядку
begin;

create or replace view public.catalog_cards with (security_invoker = true) as
select
  p.id as product_id,
  p.slug as product_slug,
  p.name as product_name,
  p.is_active,
  p.gender,
  p.season,
  p.created_at,
  b.slug as brand_slug,
  b.name as brand_name,
  cat.slug as category_slug,
  c.id as color_id,
  c.slug as color_slug,
  c.name as color_name,
  c.hex as color_hex,
  -- Найнижча ціна серед розмірів цього кольору: власна ціна варіанта або базова товару
  -- (як getVariantPrice)
  min(coalesce(v.price_override, p.base_price)) as min_price,
  -- Розміри в наявності — для фільтра розміру (sizes_in_stock @> array[42])
  coalesce(array_agg(v.size order by v.size) filter (where v.stock > 0), '{}') as sizes_in_stock,
  coalesce(bool_or(v.stock > 0), false) as in_stock,
  -- Прев'ю — перше фото цього кольору (позиції без дірок, 0023)
  (
    select i.storage_path
    from public.product_images i
    where i.product_id = p.id and i.color_id = c.id and i.position = 0
  ) as cover_path,
  -- Найвища ціна серед розмірів цього кольору: min_price < max_price — картка пише «від»
  max(coalesce(v.price_override, p.base_price)) as max_price
from public.products p
join public.product_variants v on v.product_id = p.id
join public.colors c on c.id = v.color_id
join public.brands b on b.id = p.brand_id
join public.categories cat on cat.id = p.category_id
group by p.id, c.id, b.id, cat.id;

commit;
