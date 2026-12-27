-- Індекс для обмеження спроб входу за email.
--
-- Вхід тепер іде через сервер, тож для Supabase Auth усі покупці приходять з однієї IP —
-- його ліміт за IP вже не стримує перебір паролів одного акаунта, а зловмисник вичерпав би
-- його за всіх. Тому signIn перед signInWithPassword сам рахує невдалі спроби для email
-- за останні 15 хвилин з audit_log (login_failed, 0026).
--
-- Частковий індекс: лише login_failed, решта журналу його не роздуває.
-- Вираз (changes ->> 'email') — той самий, що генерує PostgREST для фільтра changes->>email
create index audit_log_login_failed_email_idx
on public.audit_log ((changes ->> 'email'), created_at desc)
where action = 'login_failed';
