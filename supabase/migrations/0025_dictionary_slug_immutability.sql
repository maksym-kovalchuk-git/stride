-- Довідники: slug незмінний на рівні бази, назва бренду й категорії унікальна.
--
-- slug стоїть в адресах фільтрів каталогу (?brand=vantera, ?color=black), тож його зміна
-- зламала б збережені посилання. Зараз це тримає лише інтерфейс (/admin/catalog не надсилає slug),
-- а запит напряму через PostgREST чи помилка в майбутньому коді змінили б його. Як size/color_id
-- у 0020: база дозволяє оновлювати лише ті колонки, які можна змінювати
begin;

-- 1. Колонкові права на update.
-- Табличне право update (за замовчуванням Supabase) покриває всі колонки, і revoke (slug) його
-- не забрав би — тому, як у 0018, спершу забираємо update цілком, потім видаємо по колонках.
-- anon — теж: йому update не потрібен узагалі (RLS однаково не пустив би, але права — перша лінія).
-- insert не чіпаємо: новий запис задає slug, і це дозволено
revoke update on public.brands, public.categories, public.colors from anon, authenticated;
grant update (name) on public.brands, public.categories to authenticated;
grant update (name, hex) on public.colors to authenticated;

-- 2. Назва бренду й категорії унікальна без урахування регістру — як colors_name_unique (0019).
-- Інакше «Nike» і «nike» були б двома рядками в селекті форми товару.
-- Дублікати вже в базі — зупиняємось і показуємо, які саме, замість незрозумілої помилки індексу
do $$
declare
  duplicates text;
begin
  -- Підзапит: group by дав би рядок на кожну групу, а into узяв би лише перший
  select string_agg(format('%s (%s)', d.name, d.n), '; ')
  into duplicates
  from (
    select lower(name) as name, count(*) as n from public.brands group by lower(name) having count(*) > 1
  ) d;
  if duplicates is not null then
    raise exception 'Дублікати назв брендів: %. Перейменуйте або об''єднайте їх перед міграцією', duplicates;
  end if;

  select string_agg(format('%s (%s)', d.name, d.n), '; ')
  into duplicates
  from (
    select lower(name) as name, count(*) as n from public.categories group by lower(name) having count(*) > 1
  ) d;
  if duplicates is not null then
    raise exception 'Дублікати назв категорій: %. Перейменуйте або об''єднайте їх перед міграцією', duplicates;
  end if;
end;
$$;

create unique index brands_name_unique on public.brands (lower(name));
create unique index categories_name_unique on public.categories (lower(name));

commit;

-- Перевірка після застосування (очікується: update лише name у brands/categories, name і hex у colors;
-- у anon — жодного update):
-- select table_name, grantee, column_name
-- from information_schema.column_privileges
-- where table_schema = 'public' and table_name in ('brands', 'categories', 'colors')
--   and privilege_type = 'UPDATE' and grantee in ('anon', 'authenticated')
-- order by 1, 2, 3;
