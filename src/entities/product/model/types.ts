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

export type Brand = {
  id: string
  name: string
  slug: string
}

export type Category = {
  id: string
  name: string
  slug: string
}

export type ProductWithRelations = Product & {
  brand: Brand
  category: Category
  images: ProductImage[]
  variants: ProductVariant[]
}