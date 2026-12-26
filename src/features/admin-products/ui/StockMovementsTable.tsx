import { formatDateTime } from '@/shared/lib/format'

import { STOCK_MOVEMENTS_LIMIT, type StockMovement } from '../api/getStockMovements'
import { STOCK_MOVEMENT_KIND_LABELS } from '../model/stockForm'

const cell = { padding: '4px 12px', textAlign: 'left', verticalAlign: 'top' } as const
const num = { ...cell, textAlign: 'right' } as const

// Зі знаком і справжнім мінусом (−), а не дефісом: +10, −2
function formatDelta(delta: number): string {
  return delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`
}

// Журнал руху варіанта, новіші зверху
export function StockMovementsTable({ movements }: { movements: StockMovement[] }) {
  if (movements.length === 0) return <p>Рухів ще не було</p>

  return (
    <>
      <table style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={cell}>Дата</th>
            <th style={cell}>Тип</th>
            <th style={num}>Зміна</th>
            <th style={num}>Залишок після</th>
            <th style={cell}>Причина</th>
            <th style={cell}>Хто</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((movement) => (
            <tr key={movement.id}>
              <td style={cell}>{formatDateTime(movement.createdAt)}</td>
              <td style={cell}>{STOCK_MOVEMENT_KIND_LABELS[movement.kind]}</td>
              <td style={num}>{formatDelta(movement.delta)}</td>
              <td style={num}>{movement.stockAfter}</td>
              {/* pre-wrap: переноси рядків з textarea зберігаються */}
              <td style={{ ...cell, whiteSpace: 'pre-wrap' }}>{movement.reason ?? '—'}</td>
              <td style={cell}>
                {movement.changedBy === null
                  ? 'Видалений користувач'
                  : (movement.changedByName ?? <code>{movement.changedBy.slice(0, 8)}</code>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {movements.length === STOCK_MOVEMENTS_LIMIT && (
        <p>
          <small>Показано останні {STOCK_MOVEMENTS_LIMIT} рухів.</small>
        </p>
      )}
    </>
  )
}
