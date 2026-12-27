import 'server-only'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import { kyivDayStartIso } from '../lib/kyivDay'
import { AUDIT_PAGE_SIZE, type AuditFilters } from '../model/auditLog'

export type AuditEntry = {
  id: number
  createdAt: string
  actorId: string | null
  actorKind: string
  // Ім'я з profiles; null — без імені, користувача видалено або імена не завантажились
  actorName: string | null
  action: string
  entity: string
  entityId: string | null
  changes: Record<string, unknown> | null
}

type Row = {
  id: number
  created_at: string
  actor_id: string | null
  actor_kind: string
  action: string
  entity: string
  entity_id: string | null
  changes: Record<string, unknown> | null
}

// Сторінка журналу, новіші зверху. Читання під RLS ("Admins can view audit log", 0026).
//
// Пагінація курсором (?before=<id>), а не offset: журнал тільки росте, offset на десятках
// тисяч записів повільний, а нові записи зсували б сторінки під час перегляду.
// id — identity, росте разом із часом, тож сортування за ним — це сортування за датою.
// Беремо на один рядок більше: він означає «є наступна сторінка» і не показується
export async function getAuditLog(
  filters: AuditFilters,
): Promise<{ entries: AuditEntry[]; nextBefore: number | null }> {
  const admin = await requireAdmin()
  if (!admin) throw new Error('getAuditLog: admin required')
  const { supabase } = admin

  let query = supabase
    .from('audit_log')
    .select('id, created_at, actor_id, actor_kind, action, entity, entity_id, changes')
    .order('id', { ascending: false })
    .limit(AUDIT_PAGE_SIZE + 1)

  if (filters.entity) query = query.eq('entity', filters.entity)
  if (filters.entity_id) query = query.eq('entity_id', filters.entity_id)
  if (filters.actor_kind) query = query.eq('actor_kind', filters.actor_kind)
  if (filters.action) query = query.eq('action', filters.action)
  // Дати — київська доба; «до» включно, тож межа — початок наступного дня
  if (filters.from) query = query.gte('created_at', kyivDayStartIso(filters.from))
  if (filters.to) query = query.lt('created_at', kyivDayStartIso(filters.to, 1))
  if (filters.before) query = query.lt('id', filters.before)

  const { data, error } = await query
  if (error) {
    console.error('getAuditLog: failed to load audit log', error)
    throw new Error('Failed to load audit log')
  }

  const rows = (data ?? []) as Row[]
  const hasMore = rows.length > AUDIT_PAGE_SIZE
  const page = hasMore ? rows.slice(0, AUDIT_PAGE_SIZE) : rows

  // actor_id посилається на auth.users, а не на profiles — імена окремим запитом,
  // як у журналі руху складу (адмін читає всі профілі)
  const ids = [...new Set(page.map((row) => row.actor_id).filter((id): id is string => id !== null))]
  const names = new Map<string, string | null>()
  if (ids.length > 0) {
    const profiles = await supabase.from('profiles').select('id, full_name').in('id', ids)
    if (profiles.error) {
      // Імена допоміжні: без них журнал однаково корисний, покажемо короткий id
      console.error('getAuditLog: failed to load profiles', profiles.error)
    }
    for (const profile of (profiles.data as { id: string; full_name: string | null }[] | null) ?? []) {
      names.set(profile.id, profile.full_name)
    }
  }

  return {
    entries: page.map((row) => ({
      id: row.id,
      createdAt: row.created_at,
      actorId: row.actor_id,
      actorKind: row.actor_kind,
      actorName: row.actor_id === null ? null : (names.get(row.actor_id) ?? null),
      action: row.action,
      entity: row.entity,
      entityId: row.entity_id,
      changes: row.changes,
    })),
    nextBefore: hasMore ? page[page.length - 1].id : null,
  }
}
