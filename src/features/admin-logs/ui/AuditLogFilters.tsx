import Link from 'next/link'

import {
  ACTION_LABELS,
  ACTOR_KIND_LABELS,
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  ACTOR_KINDS,
  ENTITY_LABELS,
  type AuditFilters,
} from '../model/auditLog'

const label = { display: 'flex', flexDirection: 'column', gap: 4 } as const

// GET-форма: фільтри потрапляють в адресу, як у списку товарів. Курсор (before) не передаємо —
// новий фільтр починає з найновіших записів. entity_id полем не показуємо (його приносять
// посилання «Історія змін»), але зберігаємо, поки адмін його не скине
export function AuditLogFilters({ filters }: { filters: AuditFilters }) {
  return (
    <form method="GET" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end', margin: '16px 0' }}>
      {filters.entity_id && <input type="hidden" name="entity_id" value={filters.entity_id} />}
      <label style={label}>
        Об&apos;єкт
        <select name="entity" defaultValue={filters.entity ?? ''}>
          <option value="">Усі</option>
          {AUDIT_ENTITIES.map((entity) => (
            <option key={entity} value={entity}>
              {ENTITY_LABELS[entity]}
            </option>
          ))}
        </select>
      </label>
      <label style={label}>
        Хто
        <select name="actor_kind" defaultValue={filters.actor_kind ?? ''}>
          <option value="">Усі</option>
          {ACTOR_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {ACTOR_KIND_LABELS[kind]}
            </option>
          ))}
        </select>
      </label>
      <label style={label}>
        Дія
        <select name="action" defaultValue={filters.action ?? ''}>
          <option value="">Усі</option>
          {AUDIT_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {ACTION_LABELS[action]}
            </option>
          ))}
        </select>
      </label>
      <label style={label}>
        Від
        <input type="date" name="from" defaultValue={filters.from ?? ''} />
      </label>
      <label style={label}>
        До (включно)
        <input type="date" name="to" defaultValue={filters.to ?? ''} />
      </label>
      <button type="submit">Показати</button>
      <Link href="/admin/logs">Скинути</Link>
    </form>
  )
}
