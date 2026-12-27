import Link from 'next/link'

import { getAuditLog } from '@/features/admin-logs/api/getAuditLog'
import { auditFilterSchema, ENTITY_LABELS, type AuditFilters } from '@/features/admin-logs/model/auditLog'
import { AuditLogFilters } from '@/features/admin-logs/ui/AuditLogFilters'
import { AuditLogTable } from '@/features/admin-logs/ui/AuditLogTable'

// Журнал дій (audit_log, 0026). Доступ — layout адмінки (requireAdmin), читання — під RLS.
// Фільтри й курсор — в адресі: посилання «Історія змін» зі сторінок товару й замовлення
// відкривають журнал одного об'єкта

function buildHref(filters: AuditFilters, before?: number): string {
  const sp = new URLSearchParams()
  for (const key of ['entity', 'entity_id', 'actor_kind', 'action', 'from', 'to'] as const) {
    const value = filters[key]
    if (value) sp.set(key, value)
  }
  if (before) sp.set('before', String(before))
  const query = sp.toString()
  return query ? `/admin/logs?${query}` : '/admin/logs'
}

export default async function AdminLogsPage({ searchParams }: PageProps<'/admin/logs'>) {
  // Значення не зі списку чи кривий формат — фільтр ігнорується (catch у схемі)
  const filters = auditFilterSchema.parse(await searchParams)
  const { entries, nextBefore } = await getAuditLog(filters)

  return (
    <div>
      <h1>Журнал</h1>

      {filters.entity_id && (
        <p>
          Історія: {filters.entity ? ENTITY_LABELS[filters.entity] : 'об’єкт'} <code>{filters.entity_id}</code>{' '}
          <Link href={buildHref({ ...filters, entity_id: undefined })}>× показати всі</Link>
        </p>
      )}

      <AuditLogFilters filters={filters} />

      {entries.length === 0 ? (
        <p>Записів немає.</p>
      ) : (
        <AuditLogTable entries={entries} />
      )}

      <div style={{ display: 'flex', gap: 16, marginTop: 16 }}>
        {/* Курсор лише вперед: «назад» — це повернення на початок, нові записи могли з'явитись */}
        {filters.before && <Link href={buildHref(filters)}>↑ До найновіших</Link>}
        {nextBefore && <Link href={buildHref(filters, nextBefore)}>Старіші →</Link>}
      </div>
    </div>
  )
}
