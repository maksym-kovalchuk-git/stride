import { formatMoney } from '@/shared/lib/format'

import type { CartItem, FreshCartVariant } from './types'

// 1 пара, 2 пари, 5 пар, 11 пар, 21 пара
function pairs(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return `${count} пара`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} пари`
  return `${count} пар`
}

// Що змінилось у кошику після звірки з базою — повідомлення для покупця.
// Чиста функція: рахує до syncCart, поки в items ще старий знімок
export function diffCart(items: CartItem[], fresh: FreshCartVariant[]): string[] {
  const byId = new Map(fresh.map((variant) => [variant.variant_id, variant]))
  const messages: string[] = []

  for (const item of items) {
    const variant = byId.get(item.variant_id)
    const label = `${variant?.name ?? item.name} (розмір ${item.size}, ${variant?.color ?? item.color})`

    if (!variant || variant.stock === 0) {
      messages.push(`${label}: немає в наявності.`)
      continue
    }
    if (variant.price !== item.price) {
      messages.push(`${label}: ціна змінилась — було ${formatMoney(item.price)}, стало ${formatMoney(variant.price)}.`)
    }
    if (item.quantity > variant.stock) {
      messages.push(`${label}: у наявності лише ${pairs(variant.stock)}, кількість зменшено.`)
    }
  }

  return messages
}
