'use server'

import { revalidatePath } from 'next/cache'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import { parseCreate, parseUpdate, type DictionaryActionState } from '../model/dictionaryForm'

// Додавання й перейменування брендів, категорій і кольорів. Як у saveProduct:
//  - requireAdmin() — зрозуміла помилка для не-адміна;
//  - запис під RLS ("Admins can manage brands/categories/colors"), не service-role ключем;
//  - .select('id') після update: під RLS не-адмін чи видалений запис дають 0 рядків без помилки.
// Видалення немає навмисно: порожній запис нічому не заважає, а бренд із товарами однаково
// не дасть видалити зовнішній ключ

const NO_ADMIN: DictionaryActionState = {
  kind: 'error',
  message: 'Немає прав адміністратора. Увійдіть під адміном ще раз.',
}

// Імена обмежень: brands_slug_key, categories_slug_key — unique з 0001;
// colors_slug_unique, colors_name_unique — індекси з 0021 і 0019;
// brands_name_unique, categories_name_unique — 0025; check — 0019, 0021
function dbErrorMessage(error: { code: string; message: string }): string | null {
  if (error.code === '23505') {
    if (error.message.includes('colors_name_unique')) return 'Такий колір уже є.'
    if (error.message.includes('brands_name_unique')) return 'Такий бренд уже є.'
    if (error.message.includes('categories_name_unique')) return 'Така категорія вже є.'
    if (/(brands_slug_key|categories_slug_key|colors_slug_unique)/.test(error.message)) {
      return 'Такий slug уже використовується.'
    }
  }
  if (error.code === '23514') return 'Перевірте формат slug або кольору.'
  return null
}

// Списки в селектах форм товару й варіанта (/admin/products/new, /admin/products/[id]) —
// layout, щоб зачепити й вкладені сторінки. Вітрина: фільтри каталогу, назва бренду й кольору
// на сторінці товару
function revalidateDictionaryPaths() {
  revalidatePath('/admin/catalog')
  revalidatePath('/admin/products', 'layout')
  revalidatePath('/catalog')
  revalidatePath('/product/[slug]', 'page')
}

export async function createDictionaryEntry(
  _prev: DictionaryActionState,
  formData: FormData,
): Promise<DictionaryActionState> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = parseCreate(formData)
  if (!parsed.success) {
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }
  const { kind, name, slug, hex } = parsed.data

  // hex — лише в colors: у brands і categories такої колонки немає
  const row: { name: string; slug: string; hex?: string | null } =
    kind === 'colors' ? { name, slug, hex } : { name, slug }
  const { error } = await admin.supabase.from(kind).insert(row).select('id').single()
  if (error) {
    const message = dbErrorMessage(error)
    if (message) return { kind: 'error', message }
    console.error('createDictionaryEntry: insert failed', { kind, error })
    return { kind: 'error', message: 'Не вдалося додати запис. Спробуйте ще раз.' }
  }

  revalidateDictionaryPaths()
  return { kind: 'ok' }
}

export async function updateDictionaryEntry(
  _prev: DictionaryActionState,
  formData: FormData,
): Promise<DictionaryActionState> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = parseUpdate(formData)
  if (!parsed.success) {
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }
  const { kind, id, name, hex } = parsed.data

  // Slug не оновлюємо: він в адресах фільтрів каталогу
  const fields: { name: string; hex?: string | null } = kind === 'colors' ? { name, hex } : { name }
  const { data, error } = await admin.supabase.from(kind).update(fields).eq('id', id).select('id')
  if (error) {
    const message = dbErrorMessage(error)
    if (message) return { kind: 'error', message }
    console.error('updateDictionaryEntry: update failed', { kind, error })
    return { kind: 'error', message: 'Не вдалося зберегти. Спробуйте ще раз.' }
  }
  if (!data || data.length === 0) {
    return { kind: 'error', message: 'Запис не знайдено: можливо, його видалили.' }
  }

  revalidateDictionaryPaths()
  return { kind: 'ok' }
}
