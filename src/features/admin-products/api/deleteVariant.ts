'use server'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import { deleteVariantSchema, type VariantActionState } from '../model/variantForm'
import { revalidateVariantPaths } from './revalidateVariantPaths'

// Видалення варіанта, внесеного помилково. Захист — у базі (0020):
//  - restrictive-політика пускає лише stock = 0; інакше RLS дає 0 рядків без помилки;
//  - варіант із замовленнями, рухами складу чи картинками тримає зовнішній ключ (23503).
// Заздалегідь нічого не перевіряємо: база відповідає сама
export async function deleteVariant(_prev: VariantActionState, formData: FormData): Promise<VariantActionState> {
  const admin = await requireAdmin()
  if (!admin) {
    return { kind: 'error', message: 'Немає прав адміністратора. Увійдіть під адміном ще раз.' }
  }

  const parsed = deleteVariantSchema.safeParse({
    productId: formData.get('productId'),
    variantId: formData.get('variantId'),
  })
  if (!parsed.success) return { kind: 'error', message: 'Некоректні дані.' }
  const { productId, variantId } = parsed.data

  const { data, error } = await admin.supabase
    .from('product_variants')
    .delete()
    .eq('id', variantId)
    .eq('product_id', productId)
    .select('id')
  if (error) {
    if (error.code === '23503') {
      return {
        kind: 'error',
        message: 'Варіант уже є в замовленнях, журналі руху або має фото — його не можна видалити.',
      }
    }
    console.error('deleteVariant: delete failed', error)
    return { kind: 'error', message: 'Не вдалося видалити варіант. Спробуйте ще раз.' }
  }
  // RLS не каже, чому 0 рядків, тож текст охоплює обидві причини
  if (!data || data.length === 0) {
    return {
      kind: 'error',
      message: 'Варіант не знайдено або на складі є пари. Спершу спишіть залишок коригуванням.',
    }
  }

  revalidateVariantPaths(productId)
  return { kind: 'ok' }
}
