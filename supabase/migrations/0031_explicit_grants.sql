-- Явні права на таблиці для ролей API.
--
-- Досі міграції покладались на права, які Supabase сам видавав новим таблицям. Нові проєкти
-- (і локальна база) їх більше не видають: на базі, зібраній з міграцій, каталог, кошик і
-- замовлення відповідали б 42501. Тут увесь список прав записаний явно, тож база виходить
-- однаковою всюди.
--
-- Спершу забираємо все, потім видаємо лише потрібне коду. revoke на таблицю забирає й
-- колонкові права (0013, 0018, 0019, 0025), тому нижче вони повторені.
-- Права — перша лінія, рядки далі обмежує RLS. Жодна політика тут не змінюється
begin;

revoke all on all tables in schema public from anon, authenticated;

-- Нова таблиця не відкривається сама: права на неї видає її ж міграція
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;

-- Сервер (service role): оплата, звірка, журнал входів. RLS на нього не діє
grant select, insert, update, delete on all tables in schema public to service_role;

-- Вітрина: гість і покупець лише читають
grant select on
  public.products, public.product_variants, public.product_images,
  public.brands, public.categories, public.colors, public.catalog_cards
to anon, authenticated;

-- Кабінет і адмінка: читання, рядки обмежує RLS. Замовлення пишуть лише функції й сервер.
-- Гостю нічого: статус свого замовлення він отримує через сервер
grant select on
  public.profiles, public.addresses, public.orders, public.order_items,
  public.order_status_history, public.stock_movements, public.audit_log
to authenticated;

-- Профіль: лише ім'я й телефон, не role (0013)
grant update (full_name, phone) on public.profiles to authenticated;

-- Запис у каталог: рядки обмежують політики "Admins can manage …".
-- delete на products немає навмисно: товари приховують, а не видаляють
grant insert, update on public.products to authenticated;

-- stock — лише через admin_adjust_stock (0018); розмір і колір незмінні (0020)
grant insert (product_id, size, color_id, sku, price_override) on public.product_variants to authenticated;
grant update (sku, price_override) on public.product_variants to authenticated;
grant delete on public.product_variants to authenticated;

-- Довідники: slug незмінний (0025). product_images — лише через функції (0023)
grant insert, delete on public.brands, public.categories, public.colors to authenticated;
grant update (name) on public.brands, public.categories to authenticated;
grant update (name, hex) on public.colors to authenticated;

-- is_admin() викликають політики RLS від імені того, хто питає
grant execute on function public.is_admin() to anon, authenticated, service_role;

commit;