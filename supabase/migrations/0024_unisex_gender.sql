-- Унісекс: модель для всіх, без поділу на чоловічу й жіночу.
-- Обмеження з 0004 перестворюємо з новим значенням: check не можна змінити на місці
begin;

alter table public.products drop constraint products_gender_check;

alter table public.products add constraint products_gender_check
  check (gender in ('male', 'female', 'unisex', 'kids'));

commit;