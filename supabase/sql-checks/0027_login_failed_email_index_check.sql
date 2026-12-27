-- Перевірка 0027: запит обмеження спроб входу справді йде за індексом.
-- Запускати цілком у SQL Editor після 0027. Транзакція з rollback — дані не змінюються.
-- Успіх — 'login_failed index: усі перевірки пройшли'
begin;

-- Записи для запиту — як їх пише logAuthEvent
insert into public.audit_log (actor_kind, action, entity, changes)
select 'guest', 'login_failed', 'auth', jsonb_build_object('email', 'check-' || g || '@example.com', 'reason', 'invalid_credentials')
from generate_series(1, 50) g;

-- На маленькій таблиці планувальник і так вибрав би seq scan — забороняємо його,
-- щоб перевірити, що індекс узагалі підходить до запиту
set local enable_seqscan = off;

do $$
declare
  v_plan text := '';
  v_line text;
  v_count int;
begin
  -- Той самий запит, що робить isLoginThrottled (loginThrottle.ts) через PostgREST
  for v_line in
    execute $q$
      explain select count(*) from public.audit_log
      where action = 'login_failed'
        and changes ->> 'email' = 'check-7@example.com'
        and changes ->> 'reason' <> 'rate_limited'
        and created_at >= now() - interval '15 minutes'
    $q$
  loop
    v_plan := v_plan || v_line || E'\n';
  end loop;

  if v_plan not like '%audit_log_login_failed_email_idx%' then
    raise exception 'Запит не використовує audit_log_login_failed_email_idx:%', E'\n' || v_plan;
  end if;

  select count(*) into v_count from public.audit_log
  where action = 'login_failed'
    and changes ->> 'email' = 'check-7@example.com'
    and changes ->> 'reason' <> 'rate_limited'
    and created_at >= now() - interval '15 minutes';
  if v_count <> 1 then
    raise exception 'Очікувалась 1 спроба для check-7, є %', v_count;
  end if;
end $$;

select 'login_failed index: усі перевірки пройшли' as result;

rollback;
