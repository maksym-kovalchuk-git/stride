import { createClient } from '@/shared/lib/supabase/server'

import type { Color } from '../model/types'

// Кольори для фільтра каталогу — лише ті, що є хоча б в одному варіанті в наявності
// активного товару. stock > 0 — бо фільтр кольору в getProducts і так бере лише варіанти
// в наявності: розпроданий колір давав би порожній каталог.
// Два рівні !inner: варіант лишається, лише якщо його товар активний, колір — лише якщо
// лишився хоч один варіант. limit(1) — потрібен лише факт наявності.
// Для повного довідника (адмінка) — не ця функція: там потрібні й кольори без товарів
export async function getFilterColors(): Promise<Color[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('colors')
    .select('id, name, slug, hex, product_variants!inner(id, products!inner(id))')
    .eq('product_variants.products.is_active', true)
    .gt('product_variants.stock', 0)
    .limit(1, { referencedTable: 'product_variants' })
    .order('name')

  if (error) {
    // Як і getProducts: каталог без фільтра кольору краще, ніж сторінка помилки
    console.error('getFilterColors: failed to load colors', error)
    return []
  }
  return ((data ?? []) as Color[]).map(({ id, name, slug, hex }) => ({ id, name, slug, hex }))
}
