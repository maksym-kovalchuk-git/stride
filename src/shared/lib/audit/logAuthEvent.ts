import 'server-only'

import { createAdminClient } from '@/shared/lib/supabase/admin'

// Події входу й реєстрації в audit_log (0026). Пише лише сервер адмін-клієнтом (service role):
// клієнтам запис у журнал заборонено, тож фальшиву подію не підкинути.
// 'server-only' — щоб адмін-клієнт із сервісним ключем ніколи не потрапив у браузер.
//
// Збій запису не ламає вхід: лише лог (згодом Sentry), а користувач входить далі

export type AuthAuditAction = 'login' | 'login_failed' | 'signup'

type AuthEvent = {
  action: AuthAuditAction
  // null — невдалий вхід: хто намагався, невідомо
  userId: string | null
  changes?: Record<string, unknown>
}

export async function logAuthEvent({ action, userId, changes }: AuthEvent): Promise<void> {
  try {
    const supabase = createAdminClient()

    // Роль на момент події: адмін чи покупець. Без користувача — гість
    let actorKind: 'admin' | 'customer' | 'guest' = 'guest'
    if (userId) {
      const { data, error } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
      if (error) throw error
      actorKind = (data as { role: string | null } | null)?.role === 'admin' ? 'admin' : 'customer'
    }

    const { error } = await supabase.from('audit_log').insert({
      actor_id: userId,
      actor_kind: actorKind,
      action,
      entity: 'auth',
      entity_id: userId,
      changes: changes ?? null,
    })
    if (error) throw error
  } catch (error) {
    console.error('logAuthEvent: failed to write audit event', { action, userId, error })
  }
}
