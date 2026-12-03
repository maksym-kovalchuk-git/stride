'use server'

import { redirect } from 'next/navigation'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import { createVariantSchema, updateVariantSchema, type VariantActionState } from '../model/variantForm'
import { revalidateVariantPaths } from './revalidateVariantPaths'

// Створення й редагування варіанта. Як у saveProduct: requireAdmin() — зрозуміла помилка
// для не-адміна, запис — під RLS ("Admins can manage variants"), а .select('id') після update
// ловить мовчазні 0 рядків. stock тут не пишеться: новий варіант стартує з 0,
// товар на нього — приходом через admin_adjust_stock (0018)

const NO_ADMIN: VariantActionState = {
  kind: 'error',
  message: 'Немає прав адміністратора. Увійдіть під адміном ще раз.',
}

function dbErrorMessage(error: { code: string; message: string }): string | null {
  if (error.code === '23505' && error.message.includes('product_variants_sku_key')) {
    return 'Такий SKU вже використовується.'
  }
  if (error.code === '23505' && error.message.includes('product_variants_product_size_color_unique')) {
    return 'У товару вже є цей розмір у цьому кольорі.'
  }
  // Товар або колір видалили, поки форма була відкрита
  if (error.code === '23503') return 'Товар або колір не знайдено.'
  return null
}

export async function createVariant(_prev: VariantActionState, formData: FormData): Promise<VariantActionState> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = createVariantSchema.safeParse({
    productId: formData.get('productId'),
    size: formData.get('size'),
    colorId: formData.get('colorId'),
    sku: formData.get('sku'),
    priceOverride: formData.get('priceOverride') ?? '',
  })
  if (!parsed.success) {
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }
  const { productId, size, colorId, sku, priceOverride } = parsed.data
  const { supabase } = admin

  // Текстова color лишається, поки каталог і кошик її читають (0019): пишемо назву з довідника,
  // щоб вона не розійшлася з color_id
  const colorResult = await supabase.from('colors').select('name').eq('id', colorId).maybeSingle()
  if (colorResult.error) {
    console.error('createVariant: failed to read color', colorResult.error)
    return { kind: 'error', message: 'Не вдалося створити варіант. Спробуйте ще раз.' }
  }
  if (!colorResult.data) return { kind: 'error', message: 'Товар або колір не знайдено.' }

  const { error } = await supabase.from('product_variants').insert({
    product_id: productId,
    size,
    color: (colorResult.data as { name: string }).name,
    color_id: colorId,
    sku,
    price_override: priceOverride,
  })
  if (error) {
    const message = dbErrorMessage(error)
    if (message) return { kind: 'error', message }
    console.error('createVariant: insert failed', error)
    return { kind: 'error', message: 'Не вдалося створити варіант. Спробуйте ще раз.' }
  }

  revalidateVariantPaths(productId)
  return { kind: 'ok' }
}

export async function updateVariant(_prev: VariantActionState, formData: FormData): Promise<VariantActionState> {
  const admin = await requireAdmin()
  if (!admin) return NO_ADMIN

  const parsed = updateVariantSchema.safeParse({
    productId: formData.get('productId'),
    variantId: formData.get('variantId'),
    sku: formData.get('sku'),
    priceOverride: formData.get('priceOverride') ?? '',
  })
  if (!parsed.success) {
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }
  const { productId, variantId, sku, priceOverride } = parsed.data

  // product_id у фільтрі: id варіанта з форми одного товару не змінить варіант іншого
  const { data, error } = await admin.supabase
    .from('product_variants')
    .update({ sku, price_override: priceOverride })
    .eq('id', variantId)
    .eq('product_id', productId)
    .select('id')
  if (error) {
    const message = dbErrorMessage(error)
    if (message) return { kind: 'error', message }
    console.error('updateVariant: update failed', error)
    return { kind: 'error', message: 'Не вдалося зберегти варіант. Спробуйте ще раз.' }
  }
  if (!data || data.length === 0) return { kind: 'error', message: 'Варіант не знайдено.' }

  revalidateVariantPaths(productId)
  // Назад до товару без ?variant: форма редагування закривається. redirect кидає виняток — останнім
  redirect(`/admin/products/${productId}`)
}
