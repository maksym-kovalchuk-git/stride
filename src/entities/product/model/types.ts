import type { Brand } from '@/entities/brand/model/types'
import type { Category } from '@/entities/category/model/types'
import type { Color } from '@/entities/color/model/types'

export type Gender = 'male' | 'female' | 'unisex' | 'kids'
export type Season = 'spring_summer' | 'demi_season' | 'winter' | 'all_season'

export type Product = {
  id: string
  brand_id: string
  category_id: string
  name: string
  slug: string
  description: string | null
  base_price: number
  material: string | null
  season: Season | null
  gender: Gender | null
  is_active: boolean
  created_at: string
}

export type ProductVariant = {
  id: string
  product_id: string
  size: number
  // Вкладений рядок colors через color_id
  color: Color
  sku: string
  stock: number
  price_override: number | null
}

// Фото прив'язане до кольору товару (0023). Адреса файлу — productImageUrl(storage_path, розмір)
export type ProductImage = {
  id: string
  color_id: string
  storage_path: string
  // 0..7 у межах кольору
  position: number
}

// Картка каталогу — рядок view catalog_cards (0028): одна пара «товар + колір»
export type CatalogCard = {
  productId: string
  productSlug: string
  productName: string
  brandName: string
  colorId: string
  colorSlug: string
  colorName: string
  colorHex: string | null
  // Найнижча й найвища ціна серед розмірів цього кольору (max_price — 0029)
  minPrice: number
  maxPrice: number
  inStock: boolean
  // storage_path першого фото кольору; null — фото немає
  coverPath: string | null
}

export type ProductWithRelations = Product & {
  brand: Brand
  category: Category
  images: ProductImage[]
  variants: ProductVariant[]
}