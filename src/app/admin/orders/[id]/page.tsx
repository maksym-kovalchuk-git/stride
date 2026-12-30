import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'

import {
  novaPoshtaTrackingUrl,
  paymentMethodLabel,
  shortOrderId,
  statusLabel,
} from '@/entities/order/model/orderFormat'
import { needsRefund } from '@/features/admin-orders/model/orderFormat'
import { OrderStatusActions } from '@/features/admin-orders/ui/OrderStatusActions'
import { OrderStatusRollback } from '@/features/admin-orders/ui/OrderStatusRollback'
import { formatDateTime, formatMoney } from '@/shared/lib/format'
import { createClient } from '@/shared/lib/supabase/server'

// Деталі замовлення в адмінці. Усі запити — серверним клієнтом користувача, тобто під RLS
// (is_admin() у політиках orders, addresses, order_items, order_status_history, profiles).
// Зміна статусу — OrderStatusActions (серверна дія + admin_set_order_status).

// Клієнт без згенерованих типів не знає зв'язків «багато до одного», тож рядки описуємо явно
type OrderRow = {
  id: string
  created_at: string
  status: string
  payment_method: string
  total_amount: number
  liqpay_status: string | null
  liqpay_payment_id: string | null
  liqpay_order_id: string | null
  payment_attempts: number
  user_id: string | null
  np_ttn: string | null
  addresses: {
    recipient_first_name: string | null
    recipient_last_name: string | null
    phone: string | null
    np_city_name: string | null
    np_branch_name: string | null
  } | null
}

// Назва, колір і розмір — знімок на момент купівлі (0030): адмін бачить те, що купили,
// а не поточну назву після перейменування. SKU — з варіанта (поточний, для складу)
type ItemRow = {
  id: string
  quantity: number
  price_at_purchase: number
  product_name: string
  color_name: string
  size: number
  // variant_id nullable у схемі (0001), тож і вкладений рядок може бути null
  product_variants: { sku: string } | null
}

type HistoryRow = {
  id: number
  from_status: string
  to_status: string
  changed_by: string | null
  changed_at: string
  reason: string | null
}

type ProfileRow = { id: string; full_name: string | null }

const sectionStyle = { marginTop: 24 } as const
const cellStyle = { padding: '4px 12px 4px 0' } as const

export default async function AdminOrderDetailsPage({ params }: PageProps<'/admin/orders/[id]'>) {
  const { id } = await params
  // Не uuid → 404: інакше Postgres кине помилку типу (22P02), і адмін побачить 500
  const parsedId = z.uuid().safeParse(id)
  if (!parsedId.success) notFound()
  const orderId = parsedId.data

  const supabase = await createClient()

  const [orderResult, itemsResult, historyResult] = await Promise.all([
    supabase
      .from('orders')
      .select(
        'id, created_at, status, payment_method, total_amount, ' +
          'liqpay_status, liqpay_payment_id, liqpay_order_id, payment_attempts, user_id, np_ttn, ' +
          'addresses(recipient_first_name, recipient_last_name, phone, np_city_name, np_branch_name)',
      )
      .eq('id', orderId)
      .maybeSingle(),
    supabase
      .from('order_items')
      .select('id, quantity, price_at_purchase, product_name, color_name, size, product_variants(sku)')
      .eq('order_id', orderId)
      .order('id'),
    supabase
      .from('order_status_history')
      .select('id, from_status, to_status, changed_by, changed_at, reason')
      .eq('order_id', orderId)
      .order('changed_at')
      .order('id'),
  ])

  // Збій бази — помилка сторінки, а не порожні блоки чи 404: інакше збій виглядав би як «немає даних»
  for (const [name, result] of [
    ['order', orderResult],
    ['items', itemsResult],
    ['history', historyResult],
  ] as const) {
    if (result.error) {
      console.error(`admin order details: failed to load ${name}`, result.error)
      throw new Error(`Failed to load order ${name}`)
    }
  }

  const order = orderResult.data as OrderRow | null
  if (!order) notFound()

  const items = (itemsResult.data as ItemRow[] | null) ?? []
  const history = (historyResult.data as HistoryRow[] | null) ?? []

  // changed_by посилається на auth.users, а не на profiles, тож вкладеним запитом ім'я не взяти.
  // Адмін читає всі профілі (політика "Admins can view all profiles", 0002) — окремий запит
  const changedByIds = [...new Set(history.map((h) => h.changed_by).filter((v): v is string => v !== null))]
  const names = new Map<string, string | null>()
  if (changedByIds.length > 0) {
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', changedByIds)
    if (error) {
      // Імена допоміжні: без них історія однаково корисна, показуємо id
      console.error('admin order details: failed to load profiles', error)
    }
    for (const p of (profiles as ProfileRow[] | null) ?? []) names.set(p.id, p.full_name)
  }

  // Разом — з price_at_purchase, а не з поточної ціни товару: ціна могла змінитися після покупки
  const itemsTotal = items.reduce((sum, item) => sum + Number(item.price_at_purchase) * item.quantity, 0)
  // total_amount рахує create_order тими самими цінами; розбіжність означала б помилку даних
  const totalsMismatch = Math.abs(itemsTotal - Number(order.total_amount)) > 0.005

  const address = order.addresses
  const recipient = [address?.recipient_first_name, address?.recipient_last_name].filter(Boolean).join(' ')

  return (
    <div>
      <p style={{ display: 'flex', gap: 16 }}>
        <Link href="/admin/orders">← До списку</Link>
        {/* Усі зміни статусу, оплати й ТТН, зокрема від webhook і cron (0026) */}
        <Link href={`/admin/logs?entity=orders&entity_id=${order.id}`}>Журнал</Link>
      </p>

      <h1>
        Замовлення <code>{shortOrderId(order.id)}</code>
      </h1>
      <table>
        <tbody>
          <tr>
            <td style={cellStyle}>Повний номер</td>
            <td>
              <code>{order.id}</code>
            </td>
          </tr>
          <tr>
            <td style={cellStyle}>Створено</td>
            <td>{formatDateTime(order.created_at)}</td>
          </tr>
          <tr>
            <td style={cellStyle}>Статус</td>
            <td>
              <strong>{statusLabel(order.status)}</strong>
            </td>
          </tr>
          <tr>
            <td style={cellStyle}>Оплата</td>
            <td>{paymentMethodLabel(order.payment_method)}</td>
          </tr>
          <tr>
            <td style={cellStyle}>ТТН</td>
            <td>
              {order.np_ttn ? (
                <a href={novaPoshtaTrackingUrl(order.np_ttn)} target="_blank" rel="noopener noreferrer">
                  <code>{order.np_ttn}</code>
                </a>
              ) : (
                '—'
              )}
            </td>
          </tr>
          <tr>
            <td style={cellStyle}>Покупець</td>
            <td>{order.user_id ? 'Зареєстрований' : 'Гість'}</td>
          </tr>
        </tbody>
      </table>

      <section style={sectionStyle}>
        <h2>Змінити статус</h2>
        <OrderStatusActions
          // key за замовленням: /admin/orders/A → /admin/orders/B — та сама сторінка, і без key React
          // зберіг би компонент разом із «Статус змінено» від замовлення A.
          // Не за статусом: тоді після успіху компонент створився б заново й повідомлення зникло б одразу
          key={order.id}
          orderId={order.id}
          status={order.status}
          paidByCard={order.payment_method === 'card_online' && order.liqpay_status === 'success'}
        />
        <OrderStatusRollback
          // Тут key і за статусом: після відкату форма створюється заново — закрита й без старої
          // причини, щоб вона випадково не пішла в наступний відкат. Результат видно в шапці й історії
          key={`${order.id}:${order.status}`}
          orderId={order.id}
          status={order.status}
          paymentMethod={order.payment_method}
        />
      </section>

      {order.payment_method === 'card_online' && (
        <section style={sectionStyle}>
          <h2>Оплата карткою</h2>
          {needsRefund(order) && (
            <p style={{ color: '#c00', fontWeight: 700 }}>
              Повернути кошти: замовлення скасоване, а оплата пройшла
            </p>
          )}
          <table>
            <tbody>
              <tr>
                <td style={cellStyle}>Статус LiqPay</td>
                <td>{order.liqpay_status ?? '—'}</td>
              </tr>
              <tr>
                <td style={cellStyle}>payment_id</td>
                <td>{order.liqpay_payment_id ? <code>{order.liqpay_payment_id}</code> : '—'}</td>
              </tr>
              <tr>
                <td style={cellStyle}>Остання спроба</td>
                <td>{order.liqpay_order_id ? <code>{order.liqpay_order_id}</code> : '—'}</td>
              </tr>
              <tr>
                <td style={cellStyle}>Спроб оплати</td>
                <td>{order.payment_attempts}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      <section style={sectionStyle}>
        <h2>Доставка</h2>
        {address ? (
          <table>
            <tbody>
              <tr>
                <td style={cellStyle}>Отримувач</td>
                <td>{recipient || '—'}</td>
              </tr>
              <tr>
                <td style={cellStyle}>Телефон</td>
                <td>{address.phone ?? '—'}</td>
              </tr>
              <tr>
                <td style={cellStyle}>Місто</td>
                <td>{address.np_city_name ?? '—'}</td>
              </tr>
              <tr>
                <td style={cellStyle}>Відділення</td>
                <td>{address.np_branch_name ?? '—'}</td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p>Адреси немає</p>
        )}
      </section>

      <section style={sectionStyle}>
        <h2>Склад</h2>
        {items.length === 0 ? (
          <p>Товарів немає</p>
        ) : (
          <table style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left' }}>
                <th style={cellStyle}>Товар</th>
                <th style={cellStyle}>Розмір</th>
                <th style={cellStyle}>Колір</th>
                <th style={cellStyle}>SKU</th>
                <th style={cellStyle}>Кількість</th>
                <th style={cellStyle}>Ціна</th>
                <th style={cellStyle}>Сума</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const variant = item.product_variants
                return (
                  <tr key={item.id} style={{ borderTop: '1px solid #eee' }}>
                    <td style={cellStyle}>{item.product_name}</td>
                    <td style={cellStyle}>{Number(item.size)}</td>
                    <td style={cellStyle}>{item.color_name}</td>
                    <td style={cellStyle}>{variant ? <code>{variant.sku}</code> : '—'}</td>
                    <td style={cellStyle}>{item.quantity}</td>
                    <td style={cellStyle}>{formatMoney(item.price_at_purchase)}</td>
                    <td style={cellStyle}>{formatMoney(Number(item.price_at_purchase) * item.quantity)}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid #ccc' }}>
                <td style={cellStyle} colSpan={6}>
                  <strong>Разом</strong>
                </td>
                <td style={cellStyle}>
                  <strong>{formatMoney(itemsTotal)}</strong>
                </td>
              </tr>
            </tfoot>
          </table>
        )}
        {totalsMismatch && (
          <p style={{ color: '#c00' }}>
            Сума замовлення в базі ({formatMoney(order.total_amount)}) не збігається із сумою позицій
          </p>
        )}
      </section>

      <section style={sectionStyle}>
        <h2>Історія статусів</h2>
        {history.length === 0 ? (
          // Журнал з'явився в 0015: старі переходи (оплата, cron, webhook) у нього не пишуться
          <p>Змін статусу адміном ще не було</p>
        ) : (
          <table style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left' }}>
                <th style={cellStyle}>Коли</th>
                <th style={cellStyle}>Зміна</th>
                <th style={cellStyle}>Хто</th>
                <th style={cellStyle}>Причина</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} style={{ borderTop: '1px solid #eee' }}>
                  <td style={cellStyle}>{formatDateTime(h.changed_at)}</td>
                  <td style={cellStyle}>
                    {statusLabel(h.from_status)} → {statusLabel(h.to_status)}
                  </td>
                  <td style={cellStyle}>
                    {h.changed_by === null
                      ? 'Видалений користувач'
                      : (names.get(h.changed_by) ?? <code>{h.changed_by.slice(0, 8)}</code>)}
                  </td>
                  {/* pre-wrap: переноси рядків з textarea зберігаються */}
                  <td style={{ ...cellStyle, whiteSpace: 'pre-wrap' }}>{h.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
