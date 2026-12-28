-- Картки каталогу: одна на пару «товар + колір». Каталог показує кожен колір окремою
-- карткою й веде на /product/<product_slug>/<color_slug>.
--
-- View збирає все, що потрібно картці й фільтрам, тож фільтри й сортування працюють у базі,
-- а не в JS, як у getProducts.
--
-- security_invoker: view читає таблиці з правами того, хто питає, тож RLS товарів працює
-- як завжди (покупець і гість бачать лише активні — "Anyone can view active products").
-- is_active у view є — код фільтрує його явно, бо адміну RLS віддає й приховані.
--
-- Розпродані кольори лишаються у view (in_stock = false): каталог показує їх у кінці
-- з позначкою «Немає в наявності».
--
-- Внутрішній join на бренд і категорію: товар без них на вітрину не потрапляє (форма товару
-- робить їх обов'язковими; скрипт 0028_catalog_cards_check.sql зупиниться, якщо такі є)
begin;

create view public.catalog_cards with (security_invoker = true) as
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
  ) as cover_path
from public.products p
join public.product_variants v on v.product_id = p.id
join public.colors c on c.id = v.color_id
join public.brands b on b.id = p.brand_id
join public.categories cat on cat.id = p.category_id
-- group by за первинними ключами: решта колонок цих таблиць функціонально від них залежить,
-- тож Postgres дозволяє вибирати їх без агрегатів
group by p.id, c.id, b.id, cat.id;

-- Вітрина читає й гостем. Права на самі таблиці й RLS перевіряються окремо (security_invoker)
grant select on public.catalog_cards to anon, authenticated;

commit;
