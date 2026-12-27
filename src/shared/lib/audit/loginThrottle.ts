import 'server-only'

import { createAdminClient } from '@/shared/lib/supabase/admin'

// Власне обмеження спроб входу за email. Ліміт Supabase Auth рахує за IP, а вхід іде з сервера:
// для Supabase усі покупці — одна IP. Тож рахуємо невдалі спроби для email у audit_log
// (login_failed, індекс 0027).
//
// Наслідок: чужими спробами можна тимчасово заблокувати вхід у конкретний акаунт —
// плата за захист від перебору; блок знімається сам через LOGIN_FAILURE_WINDOW_MINUTES.
// Відмови через цей ліміт пишуться з reason = 'rate_limited' і не рахуються: інакше
// блок продовжувався б кожною спробою під час блоку

export const LOGIN_FAILURE_LIMIT = 5
export const LOGIN_FAILURE_WINDOW_MINUTES = 15

export async function isLoginThrottled(email: string): Promise<boolean> {
  const since = new Date(Date.now() - LOGIN_FAILURE_WINDOW_MINUTES * 60_000).toISOString()
  const { count, error } = await createAdminClient()
    .from('audit_log')
    .select('id', { count: 'exact', head: true })
    .eq('action', 'login_failed')
    .eq('changes->>email', email)
    .neq('changes->>reason', 'rate_limited')
    .gte('created_at', since)

  if (error) {
    // Збій підрахунку не блокує вхід: лишається ліміт Supabase
    console.error('isLoginThrottled: failed to count login failures', error)
    return false
  }
  return (count ?? 0) >= LOGIN_FAILURE_LIMIT
}
