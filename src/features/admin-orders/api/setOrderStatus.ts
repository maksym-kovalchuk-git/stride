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
  // Номер часто вставляють як «20 4500 1234 5678»: прибираємо всі пробіли. Формат (14 цифр)
  // і обов'язковість для shipped перевіряє база; max — лише щоб не тягнути в rpc зайве
  ttn: z
    .string()
    .max(64)
    .transform((value) => value.replace(/\s+/g, ''))
    .optional(),
  // Причина кроку назад; обов'язковість перевіряє база (reason_required), ліміт — як у базі
  reason: z.string().trim().max(500).optional(),
})

// Коди з admin_set_order_status (0015, 0017) → текст для адміна
const ERROR_MESSAGES: Record<string, string> = {
  not_admin: 'Немає прав адміністратора. Увійдіть під адміном ще раз.',
  order_not_found: 'Замовлення не знайдено.',
  invalid_status: 'Невідомий статус.',
  invalid_transition: 'Цей перехід уже неможливий: статус міг змінитися. Оновіть сторінку.',
  ttn_required: 'Введіть номер ТТН.',
  reason_required: 'Вкажіть причину відкату.',
  reason_too_long: 'Причина задовга (до 500 символів).',
}

// Порушення обмежень таблиці (0017) приходять не нашим кодом, а кодом Postgres.
// Звіряємо й назву обмеження, щоб не видати «формат ТТН» за якесь інше порушення
function constraintMessage(error: { code: string; message: string }): string | null {
  if (error.code === '23514' && error.message.includes('orders_np_ttn_format')) {
    return 'ТТН має складатися з 14 цифр.'
  }
  if (error.code === '23505' && error.message.includes('orders_np_ttn_unique')) {
    return 'Ця ТТН уже вказана в іншому замовленні.'
  }
  return null
}

export async function setOrderStatus(
  _prev: SetOrderStatusState,
  formData: FormData,
): Promise<SetOrderStatusState> {
  // status приходить із name/value натиснутої кнопки
  const parsed = inputSchema.safeParse({
    orderId: formData.get('orderId'),
    status: formData.get('status'),
    // Поле є лише тоді, коли серед переходів є shipped
    ttn: formData.get('ttn') ?? undefined,
    // Поле є лише у формі відкату
    reason: formData.get('reason') ?? undefined,
  })
  if (!parsed.success) {
    // Задовга причина — помилка адміна, а не «некоректний запит»: кажемо, що саме не так
    if (parsed.error.issues.some((issue) => issue.path[0] === 'reason')) {
      return { kind: 'error', message: ERROR_MESSAGES.reason_too_long }
    }
    return { kind: 'error', message: 'Некоректний запит.' }
  }
  const { orderId, status, ttn, reason } = parsed.data

  const supabase = await createClient()
  const { error } = await supabase.rpc('admin_set_order_status', {
    p_order_id: orderId,
    p_status: status,
    // Для інших переходів база p_ttn ігнорує; порожній рядок вона теж вважає «немає»
    p_ttn: ttn || null,
    // Для прямих переходів причина необов'язкова; якщо є — теж потрапить у журнал
    p_reason: reason || null,
  })

  if (error) {
    // raise exception 'code' приходить у error.message як є
    if (Object.hasOwn(ERROR_MESSAGES, error.message)) {
      return { kind: 'error', message: ERROR_MESSAGES[error.message] }
    }
    const message = constraintMessage(error)
    if (message) {
      return { kind: 'error', message }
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
