'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { createClient } from '@/shared/lib/supabase/server'

import { ADMIN_TARGET_STATUSES, type SetOrderStatusState } from '../model/orderTransitions'

// Серверна дія доступна будь-кому, хто надішле POST з її id, а не лише через кнопки адмінки.
// Тому права перевіряє не UI і не layout, а база: rpc викликаємо серверним клієнтом користувача
// (не service-role), і admin_set_order_status сама відповідає not_admin, якщо is_admin() = false.
// Без сесії auth.uid() = null, is_admin() теж false — окрема перевірка getUser тут не потрібна

const inputSchema = z.object({
  orderId: z.uuid(),
  status: z.enum(ADMIN_TARGET_STATUSES),
})

// Коди з admin_set_order_status (0015) → текст для адміна
const ERROR_MESSAGES: Record<string, string> = {
  not_admin: 'Немає прав адміністратора. Увійдіть під адміном ще раз.',
  order_not_found: 'Замовлення не знайдено.',
  invalid_status: 'Невідомий статус.',
  invalid_transition: 'Цей перехід уже неможливий: статус міг змінитися. Оновіть сторінку.',
}

export async function setOrderStatus(
  _prev: SetOrderStatusState,
  formData: FormData,
): Promise<SetOrderStatusState> {
  // status приходить із name/value натиснутої кнопки
  const parsed = inputSchema.safeParse({
    orderId: formData.get('orderId'),
    status: formData.get('status'),
  })
  if (!parsed.success) {
    return { kind: 'error', message: 'Некоректний запит.' }
  }
  const { orderId, status } = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_set_order_status', {
    p_order_id: orderId,
    p_status: status,
  })

  if (error) {
    // raise exception 'code' приходить у error.message як є
    if (Object.hasOwn(ERROR_MESSAGES, error.message)) {
      return { kind: 'error', message: ERROR_MESSAGES[error.message] }
    }
    // Деталі бази — лише в лог сервера: відповідь дії серіалізується на клієнт
    console.error('setOrderStatus: rpc failed', error)
    return { kind: 'error', message: 'Не вдалося змінити статус. Спробуйте ще раз.' }
  }

  // Перерендер поточної сторінки приходить у тій самій відповіді, що й результат дії
  revalidatePath(`/admin/orders/${orderId}`)
  revalidatePath('/admin/orders')
  return { kind: 'ok', status }
}
