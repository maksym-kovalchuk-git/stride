import { createClient } from '@/shared/lib/supabase/server'

import type { Brand } from '../model/types'

// Бренди для фільтра каталогу — лише з хоча б одним активним товаром: інакше клік у фільтрі
// дає порожній каталог, а помилковий бренд без товарів не потрапить на вітрину.
// is_active перевіряємо явно — адміну RLS віддає й приховані товари.
// products!inner лишає бренди, у яких знайшовся товар після фільтра; limit(1) на вкладеній
// таблиці — нам потрібен лише факт наявності, а не всі id товарів бренду
export async function getBrands(): Promise<Brand[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('brands')
    .select('id, name, slug, products!inner(id)')
    .eq('products.is_active', true)
    .limit(1, { referencedTable: 'products' })
    .order('name')

  if (error) {
    // Як getProducts: каталог без фільтра брендів краще, ніж сторінка помилки
    console.error('getBrands: failed to load brands', error)
    return []
  }
  return ((data ?? []) as Brand[]).map(({ id, name, slug }) => ({ id, name, slug }))
}
