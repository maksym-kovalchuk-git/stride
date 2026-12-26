import 'server-only'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

// Статуси, у яких пари зарезервовані: create_order уже відняв їх зі stock, але зі складу вони
// ще не пішли. shipped і delivered — уже не на полиці, cancelled — cancel_order повернув у stock.
// Має збігатися з логікою замовлень (create_order, cancel_order, admin_set_order_status)
export const RESERVING_STATUSES = ['pending', 'paid', 'processing'] as const

export type AdminVariant = {
  id: string
  size: number
  // За colorId будуються блоки фото: фото належать парі «товар + колір» (0023)
  colorId: string
  colorName: string
  sku: string
  priceOverride: number | null
  // У продажу: create_order уже відняв зарезервоване
  stock: number
  // Пари в замовленнях зі статусами RESERVING_STATUSES
  reserved: number
}

type VariantRow = {
  id: string
  size: number | string
  sku: string
  price_override: number | string | null
  stock: number
  color_id: string
  colors: { name: string } | null
}

type ReservedRow = { variant_id: string; quantity: number }

// Варіанти товару з резервом для звірки складу. Будь-яка помилка — виняток, а не нуль:
// нульовий резерв через збій виглядав би як правдиве число й зіпсував би перерахунок
export async function getProductVariants(productId: string): Promise<AdminVariant[]> {
  const admin = await requireAdmin()
  // layout адмінки вже відсікає не-адмінів; сюди не-адмін потрапити не мав би
  if (!admin) throw new Error('getProductVariants: admin required')
  const { supabase } = admin

  const variantsResult = await supabase
    .from('product_variants')
    .select('id, size, sku, price_override, stock, color_id, colors(name)')
    .eq('product_id', productId)

  if (variantsResult.error) {
    console.error('getProductVariants: failed to load variants', variantsResult.error)
    throw new Error('Failed to load product variants')
  }
  const variants = (variantsResult.data ?? []) as unknown as VariantRow[]
  if (variants.length === 0) return []

  // !inner — лише рядки, чиє замовлення пройшло фільтр за статусом.
  // Обмеження: PostgREST віддає не більше 1000 рядків (max_rows) і решту відкидає мовчки, без
  // помилки, тож резерв вийшов би заниженим. Для одного товару тисяча активних позицій
  // нереальна; рахувати суму в базі — у «Відкладеному» README
  const reservedResult = await supabase
    .from('order_items')
    .select('variant_id, quantity, orders!inner(status)')
    .in(
      'variant_id',
      variants.map((variant) => variant.id),
    )
    .in('orders.status', RESERVING_STATUSES)

  if (reservedResult.error) {
    console.error('getProductVariants: failed to load reserved quantities', reservedResult.error)
    throw new Error('Failed to load reserved quantities')
  }

  const reserved = new Map<string, number>()
  for (const row of (reservedResult.data ?? []) as unknown as ReservedRow[]) {
    reserved.set(row.variant_id, (reserved.get(row.variant_id) ?? 0) + row.quantity)
  }

  return variants.map((variant) => ({
    id: variant.id,
    size: Number(variant.size),
    colorId: variant.color_id,
    // color_id not null (0019), тож колір є завжди; ?? — лише для типу
    colorName: variant.colors?.name ?? '',
    sku: variant.sku,
    priceOverride: variant.price_override === null ? null : Number(variant.price_override),
    stock: variant.stock,
    reserved: reserved.get(variant.id) ?? 0,
  }))
}
