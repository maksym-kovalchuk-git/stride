import 'server-only'

import { createClient } from '@/shared/lib/supabase/server'

export type ProductFormOption = { id: string; name: string }

// Бренди й категорії для селектів форми товару. Таблиці публічні на читання (0001)
export async function getProductFormOptions(): Promise<{
  brands: ProductFormOption[]
  categories: ProductFormOption[]
}> {
  const supabase = await createClient()
  const [brands, categories] = await Promise.all([
    supabase.from('brands').select('id, name').order('name'),
    supabase.from('categories').select('id, name').order('name'),
  ])

  if (brands.error || categories.error) {
    console.error('getProductFormOptions: failed to load', brands.error ?? categories.error)
    throw new Error('Failed to load brands and categories')
  }

  return {
    brands: (brands.data as ProductFormOption[] | null) ?? [],
    categories: (categories.data as ProductFormOption[] | null) ?? [],
  }
}
