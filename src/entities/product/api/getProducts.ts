import { createClient } from '@/shared/lib/supabase/server'
import { GENDER_FILTER_MATCHES } from '../model/attributes'
import type { Gender, ProductWithRelations } from '../model/types'
import { PRODUCT_WITH_RELATIONS_SELECT } from './productSelect'

type GetProductsParams = {
  categorySlug?: string
  brandSlug?: string
  search?: string
  minPrice?: number
  maxPrice?: number
  size?: number
  // slug кольору (0021), а не назва: назву можна перейменувати, адреса фільтра лишиться
  color?: string
  season?: string
  gender?: string
}

export async function getProducts(params: GetProductsParams = {}): Promise<ProductWithRelations[]> {
  const supabase = await createClient()

  let query = supabase
    .from('products')
    .select(PRODUCT_WITH_RELATIONS_SELECT)
    .eq('is_active', true)

  if (params.search) {
    query = query.ilike('name', `%${params.search}%`)
  }

  if (params.minPrice) {
    query = query.gte('base_price', params.minPrice)
  }

  if (params.maxPrice) {
    query = query.lte('base_price', params.maxPrice)
  }

  if (params.season) {
    query = query.eq('season', params.season)
  }

  if (params.gender) {
    // «Чоловіча»/«Жіноча» показують і унісекс. Невідоме значення з адреси — як і раніше,
    // точний збіг, тобто порожній результат, а не весь каталог
    const matches = Object.hasOwn(GENDER_FILTER_MATCHES, params.gender)
      ? GENDER_FILTER_MATCHES[params.gender as Gender]
      : [params.gender]
    query = query.in('gender', matches)
  }

  const { data, error } = await query

  if (error) {
    console.error('Error fetching products:', error)
    return []
  }

  let result = data as ProductWithRelations[]

  if (params.categorySlug) {
    result = result.filter((p) => p.category.slug === params.categorySlug)
  }

  if (params.brandSlug) {
    result = result.filter((p) => p.brand.slug === params.brandSlug)
  }

  if (params.size) {
    result = result.filter((p) =>
      p.variants.some((v) => v.size === params.size && v.stock > 0)
    )
  }

  if (params.color) {
    result = result.filter((p) =>
      p.variants.some((v) => v.color.slug === params.color && v.stock > 0)
    )
  }

  return result
}