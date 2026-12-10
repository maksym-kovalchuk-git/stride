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

// Прев'ю товару — перше фото першого кольору, у якого фото є. Беремо лише кольори варіантів:
// фото кольору, варіанти якого видалили, на вітрині не показуються.
// preferredColorId іде першим — наприклад, колір із фільтра каталогу
export function getPreviewImage(
  product: { images: ProductImage[]; variants: ProductVariant[] },
  preferredColorId?: string,
): ProductImage | undefined {
  const colorIds = getUniqueColors(product.variants).map((color) => color.id)
  if (preferredColorId && colorIds.includes(preferredColorId)) {
    colorIds.splice(colorIds.indexOf(preferredColorId), 1)
    colorIds.unshift(preferredColorId)
  }
  for (const colorId of colorIds) {
    const first = getColorImages(product.images, colorId)[0]
    if (first) return first
  }
  return undefined
}
