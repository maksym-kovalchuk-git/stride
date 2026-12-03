-- Contract-крок для довідника кольорів (0019, 0021): вітрина й адмінка читають
-- колір через color_id, текстову колонку більше ніхто не читає й не пише.
-- Колонкові права на color (0018) зникають разом з колонкою.
-- Функції в базі (create_order, cancel_order, admin_adjust_stock тощо) color не використовують —
-- це важливо, бо plpgsql-функції при drop column не перевіряються і впали б лише під час виклику
begin;

alter table public.product_variants drop column color;

commit;
