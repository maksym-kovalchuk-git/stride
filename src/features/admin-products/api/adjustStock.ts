'use server'

import { requireAdmin } from '@/shared/lib/auth/requireAdmin'

import { adjustStockSchema, type AdjustStockState } from '../model/stockForm'
import { revalidateVariantPaths } from './revalidateVariantPaths'

// Прихід або коригування залишку. requireAdmin() — лише заради зрозумілого повідомлення:
// rpc іде клієнтом користувача (не service role), і admin_adjust_stock сама перевіряє is_admin()

// Коди з admin_adjust_stock (0018). raise exception 'code' приходить у error.message як є,
// тож порівнюємо точно, а не через includes
const ERROR_MESSAGES: Record<string, string> = {
  not_admin: 'Немає прав адміністратора. Увійдіть під адміном ще раз.',
  invalid_kind: 'Невідомий тип руху.',
  invalid_delta: 'Кількість — ціле число, не нуль; для приходу більше нуля.',
  reason_required: 'Для коригування вкажіть причину.',
  reason_too_long: 'Причина задовга (до 500 символів).',
  variant_not_found: 'Варіант не знайдено.',
  stock_would_be_negative: 'Не можна списати більше, ніж є в продажу.',
}

export async function adjustStock(_prev: AdjustStockState, formData: FormData): Promise<AdjustStockState> {
  const admin = await requireAdmin()
  if (!admin) return { kind: 'error', message: ERROR_MESSAGES.not_admin }

  const parsed = adjustStockSchema.safeParse({
    productId: formData.get('productId'),
    variantId: formData.get('variantId'),
    kind: formData.get('kind'),
    delta: formData.get('delta'),
    reason: formData.get('reason') ?? '',
  })
  if (!parsed.success) {
    return { kind: 'error', message: parsed.error.issues[0]?.message ?? 'Некоректні дані.' }
  }
  const { productId, variantId, kind, delta, reason } = parsed.data

  const { data, error } = await admin.supabase.rpc('admin_adjust_stock', {
    p_variant_id: variantId,
    p_kind: kind,
    p_delta: delta,
    p_reason: reason,
  })

  if (error) {
    if (Object.hasOwn(ERROR_MESSAGES, error.message)) {
      return { kind: 'error', message: ERROR_MESSAGES[error.message] }
    }
    // Деталі бази — лише в лог сервера: відповідь дії серіалізується на клієнт
    console.error('adjustStock: rpc failed', error)
    return { kind: 'error', message: 'Не вдалося змінити залишок. Спробуйте ще раз.' }
  }

  revalidateVariantPaths(productId)
  return { kind: 'ok', stock: data as number }
}
