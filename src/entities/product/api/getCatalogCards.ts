import { escapeLike } from '@/shared/lib/escapeLike'
import { createClient } from '@/shared/lib/supabase/server'

import { GENDER_FILTER_MATCHES } from '../model/attributes'
import type { CatalogCard, Gender } from '../model/types'

export type CatalogFilters = {
  categorySlug?: string
  brandSlug?: string
  search?: string
  minPrice?: number
  maxPrice?: number
  size?: number
  // slug кольору (0021), а не назва: назву можна перейменувати, адреса фільтра лишиться
  colorSlug?: string
  season?: string
  gender?: string
}

type Row = {
  product_id: string
  product_slug: string
  product_name: string
  brand_name: string
  color_id: string
  color_slug: string
  color_name: string
  color_hex: string | null
  min_price: number
  max_price: number
  in_stock: boolean
  cover_path: string | null
}

// Картки каталогу з view catalog_cards (0028): одна на пару «товар + колір».
// Усі фільтри й сортування — у базі, а не в JS.
// is_active — явно: адміну RLS віддає й приховані товари, а каталог для всіх однаковий.
// PostgREST віддає до 1000 рядків; карток зараз десятки — пагінація знадобиться, коли їх стане сотні
export async function getCatalogCards(filters: CatalogFilters = {}): Promise<CatalogCard[]> {
  const supabase = await createClient()

  let query = supabase
    .from('catalog_cards')
    .select(
      'product_id, product_slug, product_name, brand_name, color_id, color_slug, color_name, color_hex, ' +
        'min_price, max_price, in_stock, cover_path',
    )
    .eq('is_active', true)
    // Розпродані — в кінці; далі новіші; product_id + color_id — для стабільного порядку
    .order('in_stock', { ascending: false })
    .order('created_at', { ascending: false })
    .order('product_id')
    .order('color_id')

  if (filters.categorySlug) query = query.eq('category_slug', filters.categorySlug)
  if (filters.brandSlug) query = query.eq('brand_slug', filters.brandSlug)
  if (filters.colorSlug) query = query.eq('color_slug', filters.colorSlug)
  // Розмір у наявності саме в цьому кольорі
  if (filters.size !== undefined) query = query.contains('sizes_in_stock', [filters.size])
  if (filters.season) query = query.eq('season', filters.season)
  if (filters.gender) {
    // «Чоловіча»/«Жіноча» показують і унісекс. Невідоме значення з адреси — точний збіг,
    // тобто порожній результат, а не весь каталог
    const matches = Object.hasOwn(GENDER_FILTER_MATCHES, filters.gender)
      ? GENDER_FILTER_MATCHES[filters.gender as Gender]
      : [filters.gender]
    query = query.in('gender', matches)
  }
  // Ціна картки (найнижча серед розмірів кольору), а не base_price товару
  if (filters.minPrice !== undefined) query = query.gte('min_price', filters.minPrice)
  if (filters.maxPrice !== undefined) query = query.lte('min_price', filters.maxPrice)
  if (filters.search) query = query.ilike('product_name', `%${escapeLike(filters.search)}%`)

  const { data, error } = await query
  if (error) {
    // Каталог без карток краще, ніж сторінка помилки; збій видно в лозі
    console.error('getCatalogCards: failed to load cards', error)
    return []
  }

  return ((data ?? []) as unknown as Row[]).map((row) => ({
    productId: row.product_id,
    productSlug: row.product_slug,
    productName: row.product_name,
    brandName: row.brand_name,
    colorId: row.color_id,
    colorSlug: row.color_slug,
    colorName: row.color_name,
    colorHex: row.color_hex,
    // numeric може прийти рядком
    minPrice: Number(row.min_price),
    maxPrice: Number(row.max_price),
    inStock: row.in_stock,
    coverPath: row.cover_path,
  }))
}
