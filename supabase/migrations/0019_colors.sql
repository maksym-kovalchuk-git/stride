-- Довідник кольорів замість вільного тексту у варіантах.
--
-- Навіщо: color у product_variants — довільний рядок, тож «Чорний», «чорний» і «Чорний »
-- для бази різні кольори, а фільтр каталогу й унікальність варіанта на цьому ламаються.
-- Тепер колір — рядок довідника, варіант посилається на нього через color_id.
--
-- Текстову color поки лишаємо: її читають getProducts і фільтр каталогу, VariantSelector,
-- кошик і сторінка замовлення в адмінці. Функції в базі (create_order тощо) її не використовують,
-- в order_items такої колонки немає. Перехід цих місць на color_id — окремим кроком,
-- після чого color можна буде прибрати.
begin;

-- 1. Довідник.
-- name без пробілів по краях і непорожній; унікальність без урахування регістру — через індекс
-- на lower(name). hex необов'язковий: для кольорів, перенесених з варіантів, його ще немає,
-- адмін заповнить пізніше. Формат — #rrggbb малими літерами, щоб одне значення не мало двох записів
create table public.colors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and name <> '' and length(name) <= 50),
  hex text check (hex is null or hex ~ '^#[0-9a-f]{6}$')
);

create unique index colors_name_unique on public.colors (lower(name));

alter table public.colors enable row level security;

-- Як у брендів (0001, 0002): читати всім — каталог показує колір, змінювати адміну
create policy "Anyone can view colors"
on public.colors for select
using (true);

create policy "Admins can manage colors"
on public.colors for all
using (public.is_admin());

-- 2. Перенесення кольорів з варіантів.
-- Порожній колір не має відповідника в довіднику, і not null нижче впаде з незрозумілою
-- помилкою — краще зупинитись одразу й сказати, що виправити
do $$
begin
  if exists (select 1 from public.product_variants where btrim(color) = '') then
    raise exception 'product_variants: є варіанти з порожнім color, виправте їх перед міграцією';
  end if;
end;
$$;

-- Один запис на колір без урахування регістру й пробілів по краях. З кількох написань
-- («Чорний», «чорний») береться найчастіше, за рівності — перше за алфавітом
insert into public.colors (name)
select distinct on (lower(btrim(color))) btrim(color)
from public.product_variants
group by btrim(color)
order by lower(btrim(color)), count(*) desc, btrim(color);

-- 3. Посилання варіантів на довідник.
-- on delete restrict (за замовчуванням): колір, який використовують варіанти, не видалити
alter table public.product_variants
  add column color_id uuid references public.colors(id);

update public.product_variants v
set color_id = c.id
from public.colors c
where lower(c.name) = lower(btrim(v.color));

alter table public.product_variants
  alter column color_id set not null;

-- 4. Один варіант на товар + розмір + колір.
-- Якщо вже є дублікати (зокрема ті, що різнились лише регістром кольору), індекс не створиться —
-- перелічуємо їх, щоб було видно, що об'єднати
do $$
declare
  v_duplicates text;
begin
  select string_agg(format('product %s, size %s, color %s', product_id, size, color_id), '; ')
  into v_duplicates
  from (
    select product_id, size, color_id
    from public.product_variants
    group by product_id, size, color_id
    having count(*) > 1
  ) d;

  if v_duplicates is not null then
    raise exception 'product_variants: дублікати товар + розмір + колір: %', v_duplicates;
  end if;
end;
$$;

create unique index product_variants_product_size_color_unique
  on public.product_variants (product_id, size, color_id);

-- 5. Права на нову колонку.
-- У 0018 insert/update варіантів дозволені лише на перелічені колонки, тож color_id треба додати,
-- інакше адмін не зможе створити варіант. Рядки, як і раніше, обмежує "Admins can manage variants"
grant insert (color_id), update (color_id) on public.product_variants to authenticated;

commit;
