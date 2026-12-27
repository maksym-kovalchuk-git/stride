import { ORDER_FIELD_BY_ACTION, type AuditAction } from '../model/auditLog'

// «Що змінилось» у записі журналу. Лише текст через React — без dangerouslySetInnerHTML:
// у журналі лежать дані, які ввели люди (назви, описи), і React їх екранує

const MAX_VALUE_LENGTH = 120

// Значення будь-якого типу — коротким рядком. Довге (опис товару) обрізаємо
export function formatAuditValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH)}…` : text
}

function isOldNew(value: unknown): value is { old: unknown; new: unknown } {
  return typeof value === 'object' && value !== null && 'old' in value && 'new' in value
}

const list = { margin: 0, paddingLeft: 16 } as const

function OldNew({ field, value }: { field: string; value: { old: unknown; new: unknown } }) {
  return (
    <li>
      {field}: {formatAuditValue(value.old)} → {formatAuditValue(value.new)}
    </li>
  )
}

function FieldList({ changes }: { changes: Record<string, unknown> }) {
  return (
    <ul style={list}>
      {Object.entries(changes).map(([key, value]) => (
        <li key={key}>
          {key}: {formatAuditValue(value)}
        </li>
      ))}
    </ul>
  )
}

export function AuditChanges({ action, changes }: { action: string; changes: Record<string, unknown> | null }) {
  if (!changes) return <>—</>

  // Події замовлення: {old, new} без назви поля — поле визначає дія
  const orderField = ORDER_FIELD_BY_ACTION[action as AuditAction]
  if (orderField && isOldNew(changes)) {
    return (
      <ul style={list}>
        <OldNew field={orderField} value={changes} />
      </ul>
    )
  }

  // Каталог, update: {поле: {old, new}}
  if (action === 'update') {
    return (
      <ul style={list}>
        {Object.entries(changes).map(([field, value]) =>
          isOldNew(value) ? <OldNew key={field} field={field} value={value} /> : null,
        )}
      </ul>
    )
  }

  // Профіль: назви полів без значень; роль — зі значеннями
  if (action === 'profile_updated') {
    const fields = Array.isArray(changes.fields) ? changes.fields.map(String) : []
    return (
      <ul style={list}>
        <li>поля: {fields.join(', ') || '—'}</li>
        {isOldNew(changes.role) && <OldNew field="роль" value={changes.role} />}
      </ul>
    )
  }

  // Створення й видалення — увесь рядок, згорнуто: полів багато
  if (action === 'insert' || action === 'delete') {
    return (
      <details>
        <summary>{Object.keys(changes).length} полів</summary>
        <FieldList changes={changes} />
      </details>
    )
  }

  // order_created, login, signup, login_failed — кілька коротких полів
  return <FieldList changes={changes} />
}
