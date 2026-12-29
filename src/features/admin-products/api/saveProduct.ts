'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import { productFormSchema, type SaveProductState } from '../model/productForm'

// Створення й редагування товару. Дія доступна будь-кому, хто надішле POST, тож дві перевірки:
//  - requireAdmin() на початку — зрозуміла помилка для не-адміна;
//  - .select('id') після update: під RLS не-адмін чи вже видалений товар дають 0 рядків
//    без жодної помилки, і без цієї перевірки дія звітувала б «Збережено».
// Сам запис — під RLS ("Admins can manage products"), не service-role ключем

function dbErrorMessage(error: { code: string; message: string }): string | null {
  if (error.code === '23505' && error.message.includes('products_slug_key')) {
    return 'Такий slug уже має інший товар.'
  }
  // Бренд чи категорію видалили, поки форма була відкрита
  if (error.code === '23503') {
    return 'Вибраний бренд або категорія вже не існує. Оновіть сторінку.'
  }
  return null
}

export async function saveProduct(_prev: SaveProductState, formData: FormData): Promise<SaveProductState> {
  const admin = await requireAdmin()
  if (!admin) {
    return { kind: 'error', message: 'Немає прав адміністратора. Увійдіть під адміном ще раз.' }
  }

  const parsed = productFormSchema.safeParse({
    id: formData.get('id') ?? '',
    name: formData.get('name'),
    slug: formData.get('slug'),
    description: formData.get('description') ?? '',
    base_price: formData.get('base_price'),
    brand_id: formData.get('brand_id'),
    category_id: formData.get('category_id'),
    material: formData.get('material') ?? '',
    season: formData.get('season') ?? '',
    gender: formData.get('gender') ?? '',
    is_active: formData.get('is_active') === 'on',
  })
  if (!parsed.success) {
    // Перше повідомлення схеми вже написане для адміна
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }

  const { id, ...fields } = parsed.data
  const { supabase } = admin

  if (!id) {
    const { data, error } = await supabase.from('products').insert(fields).select('id').single()
    if (error) {
      const message = dbErrorMessage(error)
      if (message) return { kind: 'error', message }
      console.error('saveProduct: insert failed', error)
      return { kind: 'error', message: 'Не вдалося створити товар. Спробуйте ще раз.' }
    }
    revalidatePath('/admin/products')
    revalidatePath('/catalog')
    // redirect кидає виняток, тож він останній; поза try/catch
    redirect(`/admin/products/${(data as { id: string }).id}`)
  }

  const { data, error } = await supabase.from('products').update(fields).eq('id', id).select('id')
  if (error) {
    const message = dbErrorMessage(error)
    if (message) return { kind: 'error', message }
    console.error('saveProduct: update failed', error)
    return { kind: 'error', message: 'Не вдалося зберегти товар. Спробуйте ще раз.' }
  }
  if (!data || data.length === 0) {
    return { kind: 'error', message: 'Товар не знайдено: можливо, його видалили.' }
  }

  revalidatePath('/admin/products')
  revalidatePath(`/admin/products/${id}`)
  // Публічні сторінки: назва, ціна чи «Активний» змінюють каталог і сторінку товару
  revalidatePath('/catalog')
  revalidatePath('/product/[slug]', 'layout')
  return { kind: 'ok' }
}
