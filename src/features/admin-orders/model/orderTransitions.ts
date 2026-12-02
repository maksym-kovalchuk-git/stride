// Дозволені переходи статусу для адміна.
// Друга копія правил з admin_set_order_status (0015, 0017). Головне — правило в базі; тут воно лише
// для зручності (показати тільки доречні кнопки). Якщо копії розійдуться, база однаково відмовить
// (invalid_transition), тож при зміні переходів правити спершу міграцію, потім цей файл.

// paid — лише як ціль кроку назад (processing → paid); без нього zod у серверній дії відкинув би відкат
export const ADMIN_TARGET_STATUSES = ['paid', 'processing', 'shipped', 'delivered', 'cancelled'] as const

export type AdminTargetStatus = (typeof ADMIN_TARGET_STATUSES)[number]

type ForwardTargetStatus = Exclude<AdminTargetStatus, 'paid'>

const TRANSITIONS: Record<string, readonly ForwardTargetStatus[]> = {
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
}

export function allowedTransitions(status: string): readonly ForwardTargetStatus[] {
  return TRANSITIONS[status] ?? []
}

// Підпис кнопки — дія, а не стан: «Відправити», а не «Відправлено»
export const TRANSITION_BUTTON_LABELS: Record<ForwardTargetStatus, string> = {
  processing: 'Взяти в обробку',
  shipped: 'Позначити відправленим',
  delivered: 'Позначити доставленим',
  cancelled: 'Скасувати замовлення',
}

// Крок назад — для виправлення помилково виставленого статусу: лише на один крок і лише з
// причиною (її вимагає база, reason_required). Скасування сюди не входить: воно незворотне
type BackTargetStatus = 'paid' | 'processing' | 'shipped'

const BACK_TRANSITIONS: Record<string, BackTargetStatus> = {
  processing: 'paid',
  shipped: 'processing',
  delivered: 'shipped',
}

export function backTransition(status: string, paymentMethod: string): BackTargetStatus | null {
  const target = BACK_TRANSITIONS[status] ?? null
  // Накладений платіж створюється одразу processing: «назад у paid» позначив би неоплачене оплаченим
  if (target === 'paid' && paymentMethod !== 'card_online') return null
  return target
}

export const BACK_BUTTON_LABELS: Record<BackTargetStatus, string> = {
  paid: 'Повернути в «Оплачено»',
  processing: 'Повернути в обробку',
  shipped: 'Повернути у «Відправлено»',
}

// Результат серверної дії для useActionState. Тип живе тут, бо файл з 'use server'
// може експортувати лише async-функції
export type SetOrderStatusState =
  | { kind: 'idle' }
  | { kind: 'ok'; status: AdminTargetStatus }
  | { kind: 'error'; message: string }
