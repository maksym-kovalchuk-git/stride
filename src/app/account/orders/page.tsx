import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { z } from 'zod'

import {
  isAwaitingCardPayment,
  paymentMethodLabel,
  shortOrderId,
  statusLabel,
} from '@/entities/order/model/orderFormat'
import { getMyOrders, MY_ORDERS_PAGE_SIZE } from '@/features/account-orders/api/getMyOrders'
import { getViewer } from '@/shared/lib/auth/getViewer'
import { formatCount, formatDateTime, formatMoney } from '@/shared/lib/format'

export const metadata: Metadata = { title: 'Мої замовлення' }

// Адресу може змінити будь-хто: невідоме значення чи масив — сторінка 1, а не помилка.
// max — щоб ?page=99999999 не перетворювався на величезний offset
const searchSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
})

const PAIRS = { one: 'пара', few: 'пари', many: 'пар' }

function pageHref(page: number): string {
  return page > 1 ? `/account/orders?page=${page}` : '/account/orders'
}

const cell = { padding: '8px 12px 8px 0' } as const

export default async function AccountOrdersPage({ searchParams }: PageProps<'/account/orders'>) {
  // layout уже пустив лише залогіненого; getViewer у cache — повторного запиту немає.
  // Перевірка лишається: сторінка не повинна покладатися на layout, щоб отримати id
  const viewer = await getViewer()
  if (!viewer) redirect('/login?next=/account/orders')

  const { page } = searchSchema.parse(await searchParams)
  const { orders, total } = await getMyOrders(viewer.userId, page)
  const totalPages = Math.max(1, Math.ceil(total / MY_ORDERS_PAGE_SIZE))

  return (
    <div>
      <h1>Мої замовлення</h1>

      {orders.length === 0 ? (
        total === 0 ? (
          <p>
            Замовлень ще немає. <Link href="/catalog">Перейти в каталог</Link>
          </p>
        ) : (
          // ?page= за межами списку
          <p>
            Тут порожньо. <Link href={pageHref(1)}>На першу сторінку</Link>
          </p>
        )
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              <th style={cell}>Номер</th>
              <th style={cell}>Дата</th>
              <th style={cell}>Статус</th>
              <th style={cell}>Товарів</th>
              <th style={cell}>Сума</th>
              <th style={cell}>Оплата</th>
              <th style={cell} />
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id} style={{ borderTop: '1px solid #eee' }}>
                <td style={cell}>
                  <Link href={`/account/orders/${order.id}`}>
                    <code>{shortOrderId(order.id)}</code>
                  </Link>
                </td>
                <td style={cell}>{formatDateTime(order.createdAt)}</td>
                <td style={cell}>
                  {statusLabel(order.status)}
                  {isAwaitingCardPayment({ status: order.status, payment_method: order.paymentMethod }) && (
                    <strong style={{ color: '#c00', marginLeft: 8 }}>Не оплачено</strong>
                  )}
                </td>
                <td style={cell}>{formatCount(order.pairs, PAIRS)}</td>
                <td style={cell}>{formatMoney(order.totalAmount)}</td>
                <td style={cell}>{paymentMethodLabel(order.paymentMethod)}</td>
                <td style={cell}>
                  <Link href={`/account/orders/${order.id}`}>Деталі</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {total > MY_ORDERS_PAGE_SIZE && (
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 16 }}>
          {page > 1 ? <Link href={pageHref(page - 1)}>← Назад</Link> : <span />}
          <span>
            Сторінка {page} з {totalPages}
          </span>
          {page < totalPages && <Link href={pageHref(page + 1)}>Далі →</Link>}
        </div>
      )}
    </div>
  )
}
