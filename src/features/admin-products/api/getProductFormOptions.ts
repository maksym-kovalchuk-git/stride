import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

export type ProductFormOption = { id: string; name: string }

// Довідники для селектів адмінки: бренди й категорії — форма товару, кольори — форма варіанта.
// Таблиці публічні на читання (0001, 0019)
export async function getProductFormOptions(): Promise<{
  brands: ProductFormOption[]
  categories: ProductFormOption[]
  colors: ProductFormOption[]
}> {
  const supabase = await createClient()
  const [brands, categories, colors] = await Promise.all([
    supabase.from('brands').select('id, name').order('name'),
    supabase.from('categories').select('id, name').order('name'),
    supabase.from('colors').select('id, name').order('name'),
  ])

  if (brands.error || categories.error || colors.error) {
    console.error('getProductFormOptions: failed to load', brands.error ?? categories.error ?? colors.error)
    throw new Error('Failed to load brands, categories and colors')
  }

  return {
    brands: (brands.data as ProductFormOption[] | null) ?? [],
    categories: (categories.data as ProductFormOption[] | null) ?? [],
    colors: (colors.data as ProductFormOption[] | null) ?? [],
  }
}
