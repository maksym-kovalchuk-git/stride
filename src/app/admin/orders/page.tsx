import Link from 'next/link'
import { z } from 'zod'

import { createClient } from '@/shared/lib/supabase/server'

// Список замовлень адмінки. Серверний компонент: дані читаються серверним клієнтом із сесією
// користувача, тобто під RLS (is_admin() у політиках orders і addresses), а не service-role ключем.
// Фільтри й пагінація — параметри адреси (?status=paid&page=2), без клієнтського JavaScript.

const PAGE_SIZE = 20

// refund — не статус у базі, а «скасоване, але оплачене»: гроші треба повернути вручну
const STATUS_FILTERS = [
  { value: 'all', label: 'Усі' },
  { value: 'pending', label: 'Очікує оплати' },
  { value: 'paid', label: 'Оплачено' },
  { value: 'processing', label: 'В обробці' },
  { value: 'shipped', label: 'Відправлено' },
  { value: 'delivered', label: 'Доставлено' },
  { value: 'cancelled', label: 'Скасовано' },
  { value: 'refund', label: 'Потрібне повернення' },
] as const

type StatusFilter = (typeof STATUS_FILTERS)[number]['value']

const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  STATUS_FILTERS.filter((f) => f.value !== 'all' && f.value !== 'refund').map((f) => [f.value, f.label]),
)

const PAYMENT_LABELS: Record<string, string> = {
  card_online: 'Картка',
  after_delivery: 'При отриманні',
}

// Адресу може змінити будь-хто: невідоме значення — це all / сторінка 1, а не помилка.
// Масив (?status=a&status=b) теж не пройде enum і впаде в catch
const searchSchema = z.object({
  status: z.enum(STATUS_FILTERS.map((f) => f.value) as [StatusFilter, ...StatusFilter[]]).catch('all'),
  // max — щоб ?page=99999999 не перетворювався на величезний offset
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
})

// Клієнт без згенерованих типів не знає, що addresses — «багато до одного» (orders.address_id),
// тож описуємо рядок явно, як StartPaymentRow у startPayment.ts
type OrderRow = {
  id: string
  created_at: string
  status: string
  payment_method: string
  total_amount: number
  liqpay_status: string | null
  addresses: {
    recipient_first_name: string | null
    recipient_last_name: string | null
    phone: string | null
    np_city_name: string | null
  } | null
}

// Часовий пояс явно: на Vercel сервер працює в UTC
const dateFormat = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'Europe/Kyiv',
  dateStyle: 'short',
  timeStyle: 'short',
})

function needsRefund(order: Pick<OrderRow, 'status' | 'liqpay_status'>): boolean {
  return order.status === 'cancelled' && order.liqpay_status === 'success'
}

function buildHref(status: StatusFilter, page = 1): string {
  const sp = new URLSearchParams()
  if (status !== 'all') sp.set('status', status)
  if (page > 1) sp.set('page', String(page))
  const query = sp.toString()
  return query ? `/admin/orders?${query}` : '/admin/orders'
}

export default async function AdminOrdersPage({ searchParams }: PageProps<'/admin/orders'>) {
  const { status, page } = searchSchema.parse(await searchParams)
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  const supabase = await createClient()

  let listQuery = supabase
    .from('orders')
    .select(
      'id, created_at, status, payment_method, total_amount, liqpay_status, ' +
        'addresses(recipient_first_name, recipient_last_name, phone, np_city_name)',
      { count: 'exact' },
    )

  if (status === 'refund') {
    listQuery = listQuery.eq('status', 'cancelled').eq('liqpay_status', 'success')
  } else if (status !== 'all') {
    listQuery = listQuery.eq('status', status)
  }

  // head: true — лише число, без рядків: адмін бачить, що є гроші до повернення, не відкриваючи фільтр
  const refundCountQuery = supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'cancelled')
    .eq('liqpay_status', 'success')

  const [list, refunds] = await Promise.all([
    // id — другий ключ: при однаковому created_at порядок між запитами не гарантований,
    // і на межі сторінок замовлення могло б показатися двічі або зникнути
    listQuery.order('created_at', { ascending: false }).order('id').range(from, to),
    refundCountQuery,
  ])

  // PGRST103: сторінка за межами списку (?page=50 при 3 сторінках) — не збій, просто порожньо
  const outOfRange = list.error?.code === 'PGRST103'
  if (list.error && !outOfRange) {
    console.error('admin orders: failed to load orders', list.error)
    throw new Error('Failed to load orders')
  }
  if (refunds.error) {
    // Лічильник допоміжний: без нього сторінка однаково корисна
    console.error('admin orders: failed to count refunds', refunds.error)
  }

  const orders = outOfRange ? [] : ((list.data as OrderRow[] | null) ?? [])
  const total = list.count ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const refundCount = refunds.count ?? 0

  return (
    <div>
      <h1>Замовлення</h1>

      <nav style={{ display: 'flex', flexWrap: 'wrap', gap: 12, margin: '16px 0' }}>
        {STATUS_FILTERS.map((f) => (
          <Link
            key={f.value}
            href={buildHref(f.value)}
            style={{ fontWeight: f.value === status ? 700 : 400 }}
          >
            {f.label}
            {f.value === 'refund' && refundCount > 0 && (
              <span style={{ color: '#c00' }}> ({refundCount})</span>
            )}
          </Link>
        ))}
      </nav>

      {orders.length === 0 ? (
        <p>
          Замовлень немає.{' '}
          {page > 1 && <Link href={buildHref(status)}>На першу сторінку</Link>}
        </p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              <th>Дата</th>
              <th>Номер</th>
              <th>Отримувач</th>
              <th>Телефон</th>
              <th>Місто</th>
              <th>Сума</th>
              <th>Оплата</th>
              <th>Статус</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const address = order.addresses
              const recipient = [address?.recipient_first_name, address?.recipient_last_name]
                .filter(Boolean)
                .join(' ')
              return (
                <tr key={order.id} style={{ borderTop: '1px solid #eee' }}>
                  <td>{dateFormat.format(new Date(order.created_at))}</td>
                  <td>
                    {/* Сторінка деталей — наступний крок */}
                    <Link href={`/admin/orders/${order.id}`}>
                      <code>{order.id.slice(0, 8)}</code>
                    </Link>
                  </td>
                  <td>{recipient || '—'}</td>
                  <td>{address?.phone ?? '—'}</td>
                  <td>{address?.np_city_name ?? '—'}</td>
                  <td>{Number(order.total_amount).toLocaleString('uk-UA')} грн</td>
                  <td>{PAYMENT_LABELS[order.payment_method] ?? order.payment_method}</td>
                  <td>{STATUS_LABELS[order.status] ?? order.status}</td>
                  <td>
                    {needsRefund(order) && (
                      <strong style={{ color: '#c00' }}>Повернути кошти</strong>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}

      {total > PAGE_SIZE && (
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 16 }}>
          {page > 1 ? <Link href={buildHref(status, page - 1)}>← Назад</Link> : <span />}
          <span>
            Сторінка {page} з {totalPages}
          </span>
          {page < totalPages && <Link href={buildHref(status, page + 1)}>Далі →</Link>}
        </div>
      )}
    </div>
  )
}
