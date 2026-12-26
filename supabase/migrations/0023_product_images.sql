-- Фото товарів: прив'язка до кольору, файли в Storage, запис лише через функції.
--
-- Фото належить парі «товар + колір»: на сторінці товару при виборі кольору показуються його фото.
-- Порядок — position без дірок (0, 1, 2…), перше фото — прев'ю. Не більше 8 фото на колір.
-- Файли: <storage_path>-600.webp і <storage_path>-1600.webp у bucket product-images
begin;

-- 1. Таблиця під нову схему.
-- Наявні рядки — заглушки з url, тож видаляємо їх і перебудовуємо колонки
delete from public.product_images;

alter table public.product_images
  drop column variant_id,
  drop column url,
  add column color_id uuid not null references public.colors(id),
  add column storage_path text not null,
  alter column product_id set not null,
  alter column position set not null,
  -- 0..7 — і є «не більше 8 фото»: дев'ятому нема куди стати
  add constraint product_images_position_range check (position between 0 and 7),
  -- Шлях без розширення: products/<product_id>/<color_id>/<uuid файлу>
  add constraint product_images_storage_path_format
    check (storage_path ~ '^products/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}$'),
  -- deferrable: при зміні порядку чи зсуві після видалення позиції посередині update
  -- тимчасово збігаються; функції відкладають перевірку до кінця транзакції
  add constraint product_images_position_unique
    unique (product_id, color_id, position) deferrable initially immediate;

-- 2. Запис лише через функції.
-- Позиції без дірок звичайними insert/update/delete з клієнта не втримати — як із залишками
-- в 0018. Читання лишається всім ("Anyone can view product images", 0001)
revoke insert, update, delete on public.product_images from anon, authenticated;

-- Блокування. Усі три функції спершу блокують рядок товару (for no key update), а не лише
-- фото: у кольору без жодного фото блокувати нічого, і два одночасні перші завантаження
-- порахували б однакову «наступну позицію». no key update не заважає іншим транзакціям
-- вставляти рядки з посиланням на товар (варіанти, замовлення), але функції фото чекають одна одну

-- Додати фото в кінець. Помилки: not_admin, color_not_in_product, invalid_path, too_many_images
create function public.admin_add_product_image(
  p_product_id uuid,
  p_color_id uuid,
  p_storage_path text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  perform 1 from products where id = p_product_id for no key update;

  -- Фото для кольору, якого не продають, нікому не потрібне. Неіснуючий товар теж сюди
  if not exists (
    select 1 from product_variants where product_id = p_product_id and color_id = p_color_id
  ) then
    raise exception 'color_not_in_product';
  end if;

  -- Рядок у базі завжди відповідає теці у сховищі. Решту формату перевіряє check
  if p_storage_path is null
     or not starts_with(p_storage_path, format('products/%s/%s/', p_product_id, p_color_id)) then
    raise exception 'invalid_path';
  end if;

  select count(*) into v_count
  from product_images
  where product_id = p_product_id and color_id = p_color_id;

  if v_count >= 8 then
    raise exception 'too_many_images';
  end if;

  -- Позиції без дірок, тож кількість наявних — і є наступна вільна
  insert into product_images (product_id, color_id, storage_path, position)
  values (p_product_id, p_color_id, p_storage_path, v_count)
  returning id into v_id;

  return v_id;
end;
$$;

-- Видалити фото й зсунути наступні. Повертає storage_path: файли зі сховища видаляє серверна дія.
-- Помилки: not_admin, image_not_found
create function public.admin_delete_product_image(p_image_id uuid)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_product_id uuid;
  v_color_id uuid;
  v_position integer;
  v_path text;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  select product_id into v_product_id from product_images where id = p_image_id;
  if not found then
    raise exception 'image_not_found';
  end if;

  perform 1 from products where id = v_product_id for no key update;

  -- Ще раз уже під блокуванням: поки чекали, фото могли видалити чи зсунути
  select color_id, position, storage_path
  into v_color_id, v_position, v_path
  from product_images
  where id = p_image_id
  for update;
  if not found then
    raise exception 'image_not_found';
  end if;

  delete from product_images where id = p_image_id;

  set constraints product_images_position_unique deferred;
  update product_images
  set position = position - 1
  where product_id = v_product_id and color_id = v_color_id and position > v_position;

  return v_path;
end;
$$;

-- Новий порядок фото товару й кольору: p_image_ids — усі його фото, від першого до останнього.
-- Помилки: not_admin, invalid_order (повтори, чогось бракує, є зайве чи чуже)
create function public.admin_reorder_product_images(
  p_product_id uuid,
  p_color_id uuid,
  p_image_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  perform 1 from products where id = p_product_id for no key update;

  -- Набір має рівно збігатися з фото цього товару й кольору:
  -- без повторів, кожен id — його фото, і кількість та сама
  if p_image_ids is null
     or (select count(distinct x) from unnest(p_image_ids) as x) <> cardinality(p_image_ids)
     or exists (
       select 1 from unnest(p_image_ids) as x
       where not exists (
         select 1 from product_images i
         where i.id = x and i.product_id = p_product_id and i.color_id = p_color_id
       )
     )
     or cardinality(p_image_ids) <> (
       select count(*) from product_images
       where product_id = p_product_id and color_id = p_color_id
     ) then
    raise exception 'invalid_order';
  end if;

  set constraints product_images_position_unique deferred;
  update product_images i
  set position = o.ord - 1
  from unnest(p_image_ids) with ordinality as o(id, ord)
  where i.id = o.id;
end;
$$;

-- Як у 0015 і 0018: execute забираємо в PUBLIC і anon, даємо authenticated,
-- а не-адміна функції відсіюють самі (not_admin)
revoke execute on function public.admin_add_product_image(uuid, uuid, text) from public, anon;
grant execute on function public.admin_add_product_image(uuid, uuid, text) to authenticated;
revoke execute on function public.admin_delete_product_image(uuid) from public, anon;
grant execute on function public.admin_delete_product_image(uuid) to authenticated;
revoke execute on function public.admin_reorder_product_images(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.admin_reorder_product_images(uuid, uuid, uuid[]) to authenticated;

-- 3. Bucket і його політики.
-- Публічний на читання: фото товарів бачать усі, а підписані посилання зламали б кеш.
-- Лише webp і до 2 МБ: сервер завжди пише оброблені webp, тож усе інше —
-- або баг, або спроба записати щось чуже.
-- Імена файлів — uuid, файл ніколи не перезаписується, тож кешувати його можна на рік
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 2097152, array['image/webp']);

create policy "Admins can upload product images"
on storage.objects for insert to authenticated
with check (bucket_id = 'product-images' and public.is_admin());

create policy "Admins can delete product images"
on storage.objects for delete to authenticated
using (bucket_id = 'product-images' and public.is_admin());

-- Storage перед видаленням читає рядок storage.objects, тож без select видалення не спрацює
create policy "Admins can read product image objects"
on storage.objects for select to authenticated
using (bucket_id = 'product-images' and public.is_admin());

-- Select лише для адміна. Покупцям він не потрібен: публічні посилання на файли працюють
-- без політики select, а загальнодоступна політика дала б будь-кому список усіх файлів bucket'а

commit;
