import Link from 'next/link'
import type { ReactNode } from 'react'

import { formatDateTimeSeconds } from '@/shared/lib/format'

import type { AuditEntry } from '../api/getAuditLog'
import {
  ACTION_LABELS,
  ACTOR_KIND_LABELS,
  ENTITY_LABELS,
  type ActorKind,
  type AuditAction,
  type AuditEntity,
} from '../model/auditLog'
import { AuditChanges } from './AuditChanges'

const cell = { padding: '6px 12px 6px 0', verticalAlign: 'top' } as const

function shortId(id: string): string {
  return id.slice(0, 8)
}

function Actor({ entry }: { entry: AuditEntry }) {
  const kind = ACTOR_KIND_LABELS[entry.actorKind as ActorKind] ?? entry.actorKind
  // Невдалий вхід: автора немає, показуємо email зі спроби
  const email = entry.action === 'login_failed' && typeof entry.changes?.email === 'string' ? entry.changes.email : null
  let who: ReactNode = null
  if (entry.actorId) who = entry.actorName ?? <code>{shortId(entry.actorId)}</code>
  else if (email) who = email

  return (
    <>
      <small style={{ color: '#666' }}>{kind}</small>
      {who && <div>{who}</div>}
    </>
  )
}

// Посилання на об'єкт, де можна. Варіант і фото — на товар, лише якщо product_id є в changes
// (insert і delete пишуть увесь рядок); для update його там немає
function entityHref(entry: AuditEntry): string | null {
  const productId = typeof entry.changes?.product_id === 'string' ? entry.changes.product_id : null
  switch (entry.entity) {
    case 'products':
      // Видалений товар — сторінки вже немає
      return entry.action === 'delete' || !entry.entityId ? null : `/admin/products/${entry.entityId}`
    case 'orders':
      return entry.entityId ? `/admin/orders/${entry.entityId}` : null
    case 'product_variants':
    case 'product_images':
      return productId ? `/admin/products/${productId}` : null
    case 'brands':
    case 'categories':
    case 'colors':
      return '/admin/catalog'
    default:
      return null
  }
}

function EntityCell({ entry }: { entry: AuditEntry }) {
  const label = ENTITY_LABELS[entry.entity as AuditEntity] ?? entry.entity
  const href = entityHref(entry)
  return (
    <>
      {href ? <Link href={href}>{label}</Link> : label}
      {entry.entityId && (
        <div>
          {/* Історія лише цього об'єкта — індекс (entity, entity_id) з 0026 */}
          <Link
            href={`/admin/logs?entity=${entry.entity}&entity_id=${encodeURIComponent(entry.entityId)}`}
            title="Усі записи цього об'єкта"
          >
            <code>{shortId(entry.entityId)}</code>
          </Link>
        </div>
      )}
    </>
  )
}

export function AuditLogTable({ entries }: { entries: AuditEntry[] }) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr style={{ textAlign: 'left' }}>
          <th style={cell}>Час</th>
          <th style={cell}>Хто</th>
          <th style={cell}>Дія</th>
          <th style={cell}>Об&apos;єкт</th>
          <th style={cell}>Що змінилось</th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id} style={{ borderTop: '1px solid #eee' }}>
            <td style={{ ...cell, whiteSpace: 'nowrap' }}>{formatDateTimeSeconds(entry.createdAt)}</td>
            <td style={cell}>
              <Actor entry={entry} />
            </td>
            <td style={cell}>{ACTION_LABELS[entry.action as AuditAction] ?? entry.action}</td>
            <td style={cell}>
              <EntityCell entry={entry} />
            </td>
            {/* anywhere: довгі значення без пробілів (id, URL) не розпирають таблицю */}
            <td style={{ ...cell, overflowWrap: 'anywhere' }}>
              <AuditChanges action={entry.action} changes={entry.changes} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
