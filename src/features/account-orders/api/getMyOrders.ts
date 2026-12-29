import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

export const MY_ORDERS_PAGE_SIZE = 20

export type MyOrder = {
  id: string
  createdAt: string
  status: string
  paymentMethod: string
  totalAmount: number
  // Сума quantity позицій — «3 пари»
  pairs: number
}

type Row = {
  id: string
  created_at: string
  status: string
  payment_method: string
  total_amount: number
  order_items: { quantity: number }[]
}

// Замовлення покупця, сторінка page (з 1). Серверний клієнт із сесією — тобто під RLS.
// user_id — явно, хоч RLS і так віддає покупцю лише свої: адміна політика
// "Admins can view all orders" пускає до всіх, і в його кабінеті був би весь магазин
// (той самий принцип, що is_active у каталозі)
export async function getMyOrders(userId: string, page: number): Promise<{ orders: MyOrder[]; total: number }> {
  const supabase = await createClient()
  const from = (page - 1) * MY_ORDERS_PAGE_SIZE
  const to = from + MY_ORDERS_PAGE_SIZE - 1

  const { data, error, count } = await supabase
    .from('orders')
    .select('id, created_at, status, payment_method, total_amount, order_items(quantity)', { count: 'exact' })
    .eq('user_id', userId)
    // id — другий ключ: при однаковому created_at порядок між запитами не гарантований,
    // і на межі сторінок замовлення могло б показатися двічі або зникнути
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to)

  // PGRST103: сторінка за межами списку (?page=50 при одній сторінці) — не збій, просто порожньо
  if (error?.code === 'PGRST103') return { orders: [], total: count ?? 0 }
  if (error) {
    console.error('getMyOrders: failed to load orders', error)
    throw new Error('Failed to load orders')
  }

  const orders = ((data ?? []) as Row[]).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    status: row.status,
    paymentMethod: row.payment_method,
    totalAmount: Number(row.total_amount),
    pairs: row.order_items.reduce((sum, item) => sum + item.quantity, 0),
  }))
  return { orders, total: count ?? 0 }
}
