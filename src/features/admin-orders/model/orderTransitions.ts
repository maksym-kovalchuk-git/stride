// Дозволені переходи статусу для адміна.
// Друга копія правил з admin_set_order_status (0015). Головне — правило в базі; тут воно лише для
// зручності (показати тільки доречні кнопки). Якщо копії розійдуться, база однаково відмовить
// (invalid_transition), тож при зміні переходів правити спершу міграцію, потім цей файл.

export const ADMIN_TARGET_STATUSES = ['processing', 'shipped', 'delivered', 'cancelled'] as const

export type AdminTargetStatus = (typeof ADMIN_TARGET_STATUSES)[number]

const TRANSITIONS: Record<string, readonly AdminTargetStatus[]> = {
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
}

export function allowedTransitions(status: string): readonly AdminTargetStatus[] {
  return TRANSITIONS[status] ?? []
}

// Підпис кнопки — дія, а не стан: «Відправити», а не «Відправлено»
export const TRANSITION_BUTTON_LABELS: Record<AdminTargetStatus, string> = {
  processing: 'Взяти в обробку',
  shipped: 'Позначити відправленим',
  delivered: 'Позначити доставленим',
  cancelled: 'Скасувати замовлення',
}

// Результат серверної дії для useActionState. Тип живе тут, бо файл з 'use server'
// може експортувати лише async-функції
export type SetOrderStatusState =
  | { kind: 'idle' }
  | { kind: 'ok'; status: AdminTargetStatus }
  | { kind: 'error'; message: string }
