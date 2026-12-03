import { createClient } from '@/shared/lib/supabase/server'
import type { ProductWithRelations } from '../model/types'
import { PRODUCT_WITH_RELATIONS_SELECT } from './productSelect'

export async function getProductBySlug(slug: string): Promise<ProductWithRelations | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_WITH_RELATIONS_SELECT)
    .eq('slug', slug)
    .eq('is_active', true)
    .single()

  if (error) {
    console.error('Error fetching product:', error)
    return null
  }

  return data as ProductWithRelations
}