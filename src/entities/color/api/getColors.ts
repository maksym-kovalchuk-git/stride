import { createClient } from '@/shared/lib/supabase/server'

import type { Color } from '../model/types'

// Усі кольори для фільтра каталогу. Таблиця публічна на читання ("Anyone can view colors", 0019)
export async function getColors(): Promise<Color[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('colors').select('id, name, slug, hex').order('name')

  if (error) {
    // Як і getProducts: каталог без фільтра кольору краще, ніж сторінка помилки
    console.error('getColors: failed to load colors', error)
    return []
  }
  return (data as Color[] | null) ?? []
}
