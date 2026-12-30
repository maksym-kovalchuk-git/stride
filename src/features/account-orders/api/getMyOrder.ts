import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

export type MyOrderDetails = {
  id: string
  createdAt: string
  status: string
  paymentMethod: string
  totalAmount: number
  liqpayStatus: string | null
  ttn: string | null
  address: {
    recipient: string
    phone: string | null
    city: string | null
    branch: string | null
  } | null
  items: MyOrderItem[]
}

export type MyOrderItem = {
  id: string
  quantity: number
  price: number
  // Знімок на момент купівлі (0030) — є завжди, навіть якщо товар приховали чи перейменували
  size: number
  colorName: string
  productName: string
  // Посилання на сторінку кольору — лише для активного товару
  href: string | null
  // storage_path першого фото кольору; null — фото немає
  imagePath: string | null
}

// Клієнт без згенерованих типів не знає зв'язків «багато до одного», тож рядки описуємо явно
type OrderRow = {
  id: string
  created_at: string
  status: string
  payment_method: string
  total_amount: number
  liqpay_status: string | null
  np_ttn: string | null
  addresses: {
    recipient_first_name: string | null
    recipient_last_name: string | null
    phone: string | null
    np_city_name: string | null
    np_branch_name: string | null
  } | null
}

// Назва, колір і розмір — знімок на момент купівлі (0030), а не поточний каталог: товар могли
// перейменувати чи приховати. Каталог — лише для посилання на сторінку кольору й фото
type ItemRow = {
  id: string
  quantity: number
  price_at_purchase: number
  product_name: string
  color_name: string
  size: number
  // variant_id nullable у схемі (0001), тож і вкладений рядок може бути null
  product_variants: {
    product_id: string
    color_id: string
    colors: { slug: string } | null
    // null для покупця, якщо товар приховали: "Anyone can view active products"
    products: { slug: string; is_active: boolean } | null
  } | null
}

type ImageRow = { product_id: string; color_id: string; storage_path: string }

// Одне замовлення покупця з позиціями; null — чуже або неіснуюче (сторінка покаже 404).
// Серверний клієнт із сесією — під RLS. user_id явно: адміна політика "Admins can view all orders"
// пускає до будь-якого замовлення, а кабінет — лише про свої.
// Позиції запитуються паралельно із замовленням, але повертаються лише разом зі знайденим
// замовленням: адміну RLS віддала б позиції й чужого.
// Збій бази — виняток (помилка сторінки), а не null: інакше збій виглядав би як «замовлення немає»
export async function getMyOrder(userId: string, orderId: string): Promise<MyOrderDetails | null> {
  const supabase = await createClient()

  const [orderResult, itemsResult] = await Promise.all([
    supabase
      .from('orders')
      .select(
        'id, created_at, status, payment_method, total_amount, liqpay_status, np_ttn, ' +
          'addresses(recipient_first_name, recipient_last_name, phone, np_city_name, np_branch_name)',
      )
      .eq('id', orderId)
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('order_items')
      .select(
        'id, quantity, price_at_purchase, product_name, color_name, size, ' +
          'product_variants(product_id, color_id, colors(slug), products(slug, is_active))',
      )
      .eq('order_id', orderId)
      .order('id'),
  ])

  if (orderResult.error) {
    console.error('getMyOrder: failed to load order', orderResult.error)
    throw new Error('Failed to load order')
  }
  const order = orderResult.data as OrderRow | null
  if (!order) return null

  if (itemsResult.error) {
    console.error('getMyOrder: failed to load order items', itemsResult.error)
    throw new Error('Failed to load order items')
  }
  const items = (itemsResult.data ?? []) as unknown as ItemRow[]

  // Фото — одним запитом для всіх товарів замовлення, далі зіставляємо за парою товар + колір.
  // Фото допоміжні: збій — заглушки замість картинок, а не помилка сторінки
  const productIds = [...new Set(items.flatMap((item) => (item.product_variants ? [item.product_variants.product_id] : [])))]
  const covers = new Map<string, string>()
  if (productIds.length > 0) {
    const { data: images, error } = await supabase
      .from('product_images')
      .select('product_id, color_id, storage_path')
      .eq('position', 0)
      .in('product_id', productIds)
    if (error) console.error('getMyOrder: failed to load product images', error)
    for (const image of (images ?? []) as ImageRow[]) {
      covers.set(`${image.product_id}:${image.color_id}`, image.storage_path)
    }
  }

  const address = order.addresses
  return {
    id: order.id,
    createdAt: order.created_at,
    status: order.status,
    paymentMethod: order.payment_method,
    totalAmount: Number(order.total_amount),
    liqpayStatus: order.liqpay_status,
    ttn: order.np_ttn,
    address: address && {
      recipient: [address.recipient_first_name, address.recipient_last_name].filter(Boolean).join(' '),
      phone: address.phone,
      city: address.np_city_name,
      branch: address.np_branch_name,
    },
    items: items.map((item) => {
      const variant = item.product_variants
      const product = variant?.products ?? null
      const color = variant?.colors ?? null
      return {
        id: item.id,
        quantity: item.quantity,
        // Ціна, назва, колір і розмір — на момент купівлі, а не поточні
        price: Number(item.price_at_purchase),
        size: Number(item.size),
        colorName: item.color_name,
        productName: item.product_name,
        // is_active явно: адміну RLS віддає й приховані товари, а їхня сторінка — 404
        href: product?.is_active && color ? `/product/${product.slug}/${color.slug}` : null,
        imagePath: variant ? (covers.get(`${variant.product_id}:${variant.color_id}`) ?? null) : null,
      }
    }),
  }
}
