-- Slug кольору — стабільна адреса для фільтра каталогу (?color=black).
--
-- Навіщо: зараз фільтр бере колір за назвою, тож перейменування («black» → «Чорний»)
-- зламало б збережені посилання, а кирилиця в URL кодується в %D0%A7….
-- name — для показу, його можна міняти; slug — для адреси, він не змінюється.
--
-- Крок expand: вітрина поки читає текстову product_variants.color.
-- Перехід вітрини на colors — окремим комітом, прибирання старої колонки — у 0022
begin;

alter table public.colors add column slug text;

-- Зараз назви — латиниця малими (black, white…), тож slug = назва
update public.colors set slug = lower(name);

-- Назва, що не годиться як slug (кирилиця, пробіли), не повинна потрапити в адресу мовчки —
-- зупиняємось і кажемо, що виправити
do $$
begin
  if exists (select 1 from public.colors where slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$') then
    raise exception 'colors: назва не годиться як slug, задайте slug вручну';
  end if;
end;
$$;

-- Надалі кожен колір мусить мати slug правильного формату: новий колір без нього
-- (наприклад, через Table Editor) не збережеться
alter table public.colors
  alter column slug set not null,
  add constraint colors_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- Один slug — один колір, інакше ?color=black не знав би, який із них мається на увазі
create unique index colors_slug_unique on public.colors (slug);

-- Права окремо не потрібні: читати колонку можуть усі ("Anyone can view colors"),
-- змінювати — адмін ("Admins can manage colors", for all)

commit;