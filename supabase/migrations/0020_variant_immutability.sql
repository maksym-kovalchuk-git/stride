-- Розмір і колір визначають варіант. Помилку введення виправляють видаленням
-- порожнього варіанта, а не зміною
begin;

-- 1. Розмір і колір незмінні.
-- Інший розмір чи колір — це інший варіант. Зміна переписала б історію замовлень
-- (order_items) і журнал руху (stock_movements): обидва посилаються на variant_id,
-- а розмір і колір беруть з варіанта.
-- Права на update в 0018/0019 видані по колонках, тож revoke по колонках їх справді забирає.
-- Лишаються sku і price_override
revoke update (size, color, color_id) on public.product_variants from authenticated;

-- 2. Видалення не руйнує історію — окремої дії не потрібно.
-- Усі ключі на product_variants створені без on delete, тобто no action:
-- order_items.variant_id (0001), stock_movements.variant_id (0018), product_images.variant_id (0001).
-- Варіант, на який є посилання, база не дасть видалити (23503)

-- 3. Видалити можна лише варіант без залишку.
-- restrictive: умова додається через AND до "Admins can manage variants", тож навіть адмін
-- напряму через PostgREST не видалить варіант з парами на складі. Варіанти із замовленнями
-- чи рухами не дасть видалити зовнішній ключ (23503).
-- Право delete у authenticated є (табличні права Supabase за замовчуванням; 0018 забрав лише
-- insert і update), тож grant не потрібен
create policy "Only empty variants can be deleted"
on public.product_variants
as restrictive
for delete
to authenticated
using (stock = 0);

commit;
