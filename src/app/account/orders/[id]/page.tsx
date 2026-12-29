import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'

import {
  isAwaitingCardPayment,
  isRefundDue,
  novaPoshtaTrackingUrl,
  paymentMethodLabel,
  shortOrderId,
  statusLabel,
} from '@/entities/order/model/orderFormat'
import { getMyOrder } from '@/features/account-orders/api/getMyOrder'
import { PayOrderButton } from '@/features/checkout/ui/PayOrderButton'
import { getViewer } from '@/shared/lib/auth/getViewer'
import { formatDateTime, formatMoney } from '@/shared/lib/format'
import { productImageUrl } from '@/shared/lib/productImageUrl'

// Деталі замовлення покупця. Чуже чи неіснуюче — 404 (getMyOrder фільтрує за user_id, RLS — друга лінія).
// Не uuid → 404 одразу: інакше Postgres кине помилку типу (22P02), і покупець побачить 500
const orderIdSchema = z.guid()

export async function generateMetadata({ params }: PageProps<'/account/orders/[id]'>): Promise<Metadata> {
  const { id } = await params
  // Без запиту до бази: номер видно з адреси, а чуже замовлення однаково буде 404
  return { title: orderIdSchema.safeParse(id).success ? `Замовлення ${shortOrderId(id)}` : 'Замовлення' }
}

const section = { marginTop: 24 } as const
const cell = { padding: '6px 12px 6px 0', verticalAlign: 'middle' } as const

export default async function AccountOrderPage({ params }: PageProps<'/account/orders/[id]'>) {
  const { id } = await params
  const parsedId = orderIdSchema.safeParse(id)
  if (!parsedId.success) notFound()

  // layout уже пустив лише залогіненого; getViewer у cache — повторного запиту немає
  const viewer = await getViewer()
  if (!viewer) redirect(`/login?next=/account/orders/${parsedId.data}`)

  const order = await getMyOrder(viewer.userId, parsedId.data)
  if (!order) notFound()

  const awaitingPayment = isAwaitingCardPayment({ status: order.status, payment_method: order.paymentMethod })
  const refundDue = isRefundDue({ status: order.status, liqpay_status: order.liqpayStatus })

  return (
    <div>
      <p>
        <Link href="/account/orders">← Мої замовлення</Link>
      </p>

      <h1>
        Замовлення <code>{shortOrderId(order.id)}</code>
      </h1>

      <table>
        <tbody>
          <tr>
            <td style={cell}>Створено</td>
            <td>{formatDateTime(order.createdAt)}</td>
          </tr>
          <tr>
            <td style={cell}>Статус</td>
            <td>
              <strong>{statusLabel(order.status)}</strong>
            </td>
          </tr>
          <tr>
            <td style={cell}>Оплата</td>
            <td>{paymentMethodLabel(order.paymentMethod)}</td>
          </tr>
        </tbody>
      </table>

      {awaitingPayment && (
        <div style={{ marginTop: 12 }}>
          <p style={{ color: '#c00', fontWeight: 600 }}>Замовлення ще не оплачено</p>
          {/* Без onRefresh: після оплати чи «вже оплачено» — сторінка успіху, яка опитує статус */}
          <PayOrderButton orderId={order.id} />
        </div>
      )}
      {refundDue && (
        <p style={{ marginTop: 12, color: '#c00', fontWeight: 600 }}>
          Замовлення скасовано. Оплату буде повернено на вашу картку.
        </p>
      )}

      <section style={section}>
        <h2>Товари</h2>
        {order.items.length === 0 ? (
          <p>Товарів немає</p>
        ) : (
          <table style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'left' }}>
                <th style={cell} />
                <th style={cell}>Товар</th>
                <th style={cell}>Розмір</th>
                <th style={cell}>Колір</th>
                <th style={cell}>Кількість</th>
                <th style={cell}>Ціна</th>
                <th style={cell}>Сума</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id} style={{ borderTop: '1px solid #eee' }}>
                  <td style={cell}>
                    {item.imagePath ? (
                      // eslint-disable-next-line @next/next/no-img-element -- готовий розмір 600 з публічного bucket'а
                      <img
                        src={productImageUrl(item.imagePath, 600)}
                        alt=""
                        style={{ width: 64, height: 64, objectFit: 'cover', display: 'block' }}
                      />
                    ) : (
                      <div aria-hidden style={{ width: 64, height: 64, background: '#f2f2f2' }} />
                    )}
                  </td>
                  <td style={cell}>
                    {item.href ? (
                      <Link href={item.href}>{item.productName}</Link>
                    ) : (
                      // Прихований товар покупцю не віддає RLS — назви немає (знімка назви в позиції теж)
                      (item.productName ?? <span style={{ color: '#666' }}>Товар більше не продається</span>)
                    )}
                  </td>
                  <td style={cell}>{item.size ?? '—'}</td>
                  <td style={cell}>{item.colorName ?? '—'}</td>
                  <td style={cell}>{item.quantity}</td>
                  <td style={cell}>{formatMoney(item.price)}</td>
                  <td style={cell}>{formatMoney(item.price * item.quantity)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid #ccc' }}>
                <td style={cell} colSpan={6}>
                  <strong>Разом</strong>
                </td>
                <td style={cell}>
                  {/* total_amount — сума, яку покупець платив, а не перерахунок позицій */}
                  <strong>{formatMoney(order.totalAmount)}</strong>
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </section>

      <section style={section}>
        <h2>Доставка</h2>
        {order.address ? (
          <table>
            <tbody>
              <tr>
                <td style={cell}>Отримувач</td>
                <td>{order.address.recipient || '—'}</td>
              </tr>
              <tr>
                <td style={cell}>Телефон</td>
                <td>{order.address.phone ?? '—'}</td>
              </tr>
              <tr>
                <td style={cell}>Місто</td>
                <td>{order.address.city ?? '—'}</td>
              </tr>
              <tr>
                <td style={cell}>Відділення</td>
                <td>{order.address.branch ?? '—'}</td>
              </tr>
              {order.ttn && (
                <tr>
                  <td style={cell}>ТТН</td>
                  <td>
                    <code>{order.ttn}</code>{' '}
                    <a href={novaPoshtaTrackingUrl(order.ttn)} target="_blank" rel="noopener noreferrer">
                      Відстежити
                    </a>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <p>Адреси немає</p>
        )}
      </section>
    </div>
  )
}
