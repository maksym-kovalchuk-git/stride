import type { Color } from '@/entities/color/model/types'

import type { ProductImage, ProductVariant } from './types'

// Кольори товару без повторів, у порядку варіантів. Колір — об'єкт, тож унікальність за id
// (Set порівнював би посилання на об'єкти)
export function getUniqueColors(variants: ProductVariant[]): Color[] {
  return [...new Map(variants.map((variant) => [variant.color.id, variant.color])).values()]
}

export type ColorOption = { color: Color; inStock: boolean }

const collator = new Intl.Collator('uk')

// Кольори товару для перемикача й редиректу з /product/<slug>: спершу ті, що є в наявності,
// розпродані — в кінці (як у каталозі); всередині — за назвою, бо порядок варіантів з PostgREST
// не гарантований, а перший колір у списку — це сторінка, куди веде редирект
export function getColorOptions(variants: ProductVariant[]): ColorOption[] {
  return getUniqueColors(variants)
    .map((color) => ({
      color,
      inStock: variants.some((variant) => variant.color.id === color.id && variant.stock > 0),
    }))
    .sort((a, b) => Number(b.inStock) - Number(a.inStock) || collator.compare(a.color.name, b.color.name))
}

// Фото одного кольору за position: PostgREST не гарантує порядку вкладених рядків
export function getColorImages(images: ProductImage[], colorId: string | null): ProductImage[] {
  return images.filter((image) => image.color_id === colorId).sort((a, b) => a.position - b.position)
}
