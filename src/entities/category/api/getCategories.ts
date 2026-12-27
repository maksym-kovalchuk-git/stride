import { createClient } from '@/shared/lib/supabase/server'

import type { Category } from '../model/types'

// Категорії для фільтра каталогу — лише з хоча б одним активним товаром, як getBrands
export async function getCategories(): Promise<Category[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, slug, products!inner(id)')
    .eq('products.is_active', true)
    .limit(1, { referencedTable: 'products' })
    .order('name')

  if (error) {
    console.error('getCategories: failed to load categories', error)
    return []
  }
  return ((data ?? []) as Category[]).map(({ id, name, slug }) => ({ id, name, slug }))
}
