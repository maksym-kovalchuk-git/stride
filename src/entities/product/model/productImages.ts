import type { Color } from '@/entities/color/model/types'

import type { ProductImage, ProductVariant } from './types'

// Кольори товару без повторів, у порядку варіантів. Колір — об'єкт, тож унікальність за id
// (Set порівнював би посилання на об'єкти)
export function getUniqueColors(variants: ProductVariant[]): Color[] {
  return [...new Map(variants.map((variant) => [variant.color.id, variant.color])).values()]
}

// Фото одного кольору за position: PostgREST не гарантує порядку вкладених рядків
export function getColorImages(images: ProductImage[], colorId: string | null): ProductImage[] {
  return images.filter((image) => image.color_id === colorId).sort((a, b) => a.position - b.position)
}
