-- Адреси покупцю — лише на читання.
-- Адреса — знімок доставки: create_order (security definer) створює окремий рядок для кожного
-- замовлення, і саме за ним адмін відправляє посилку. Політика "Users can manage own addresses"
-- (0001) була for all, тобто дозволяла й update, і delete: покупець міг з консолі змінити адресу
-- вже оплаченого замовлення, і посилка поїхала б туди. Видалення теж ламало б замовлення:
-- адмін бачив би його без адреси.
-- Адресна книга, якщо знадобиться: або окрема таблиця, або знімок переїде в orders, а addresses
-- стане книгою (див. "Відкладене" в README).
begin;

drop policy "Users can manage own addresses" on public.addresses;

create policy "Users can view own addresses"
on public.addresses for select
using (auth.uid() = user_id);

-- Друга лінія захисту, як у 0013 і 0015: без привілеїв запис не пройде, навіть якщо колись
-- хтось помилково додасть дозвільну політику. revoke all + grant select — як для
-- order_status_history у 0015: заодно забирає truncate, references, trigger за замовчуванням.
-- anon не отримує нічого: адресу гостя створює create_order, а читати її гостю напряму нема як
-- (auth.uid() = user_id для null не спрацює). create_order — security definer, його не зачеплено
revoke all on public.addresses from anon, authenticated;
grant select on public.addresses to authenticated;

commit;
