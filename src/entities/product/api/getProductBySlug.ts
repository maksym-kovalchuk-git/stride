import { cache } from 'react'

import { createClient } from '@/shared/lib/supabase/server'

import type { ProductWithRelations } from '../model/types'
import { PRODUCT_WITH_RELATIONS_SELECT } from './productSelect'

// Активний товар за slug; null — немає або прихований (сторінка покаже 404).
// cache — на один запит: generateMetadata і сторінка кольору читають той самий товар,
// і без нього це були б два однакові запити до бази.
// maybeSingle, а не single: неіснуючий slug — звичайний 404, а не помилка в лозі
export const getProductBySlug = cache(async (slug: string): Promise<ProductWithRelations | null> => {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_WITH_RELATIONS_SELECT)
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()

  if (error) {
    console.error('getProductBySlug: failed to load product', error)
    return null
  }

  return data as ProductWithRelations | null
})
