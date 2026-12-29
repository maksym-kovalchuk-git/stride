import { createClient } from '@/shared/lib/supabase/server'

import type { Color } from '../model/types'

// Кольори для фільтра каталогу — ті, у яких є хоча б одна картка: варіант активного товару.
// Наявність не перевіряємо: каталог показує й розпродані кольори (в кінці, з позначкою), і за
// таким кольором теж має бути можна відфільтрувати.
// Два рівні !inner: варіант лишається, лише якщо його товар активний, колір — лише якщо
// лишився хоч один варіант. limit(1) — потрібен лише факт наявності.
// Для повного довідника (адмінка) — не ця функція: там потрібні й кольори без товарів
export async function getFilterColors(): Promise<Color[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('colors')
    .select('id, name, slug, hex, product_variants!inner(id, products!inner(id))')
    .eq('product_variants.products.is_active', true)
    .limit(1, { referencedTable: 'product_variants' })
    .order('name')

  if (error) {
    // Каталог без фільтра кольору краще, ніж сторінка помилки
    console.error('getFilterColors: failed to load colors', error)
    return []
  }
  return ((data ?? []) as Color[]).map(({ id, name, slug, hex }) => ({ id, name, slug, hex }))
}
