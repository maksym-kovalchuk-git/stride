// Підписи й форматування замовлень — спільні для адмінки й кабінету покупця.
// Адмінське (needsRefund, переходи статусів) лишається у features/admin-orders

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Очікує оплати',
  paid: 'Оплачено',
  processing: 'В обробці',
  shipped: 'Відправлено',
  delivered: 'Доставлено',
  cancelled: 'Скасовано',
}

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  card_online: 'Картка',
  after_delivery: 'При отриманні',
}

// Невідоме значення показуємо як є: краще сирий код, ніж порожнє місце
export function statusLabel(status: string): string {
  return ORDER_STATUS_LABELS[status] ?? status
}

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method] ?? method
}

// Замовлення чекає оплати карткою: покупцю — позначка «Не оплачено» й кнопка «Оплатити».
// Чи можна оплатити саме зараз (вікно, кількість спроб), однаково вирішує start_payment_attempt
export function isAwaitingCardPayment(order: { status: string; payment_method: string }): boolean {
  return order.status === 'pending' && order.payment_method === 'card_online'
}

// Скасоване, але оплачене: гроші треба повернути на картку (вручну, див. «Відомі ризики» в README).
// Покупцю — «Оплату буде повернено», адмінці — needsRefund і фільтр «Потрібне повернення»
export function isRefundDue(order: { status: string; liqpay_status: string | null }): boolean {
  return order.status === 'cancelled' && order.liqpay_status === 'success'
}

// Сторінка відстеження на сайті Нової Пошти. ttn з бази — лише 14 цифр (check у 0017),
// encodeURIComponent — про всяк випадок, якщо формат колись розшириться
export function novaPoshtaTrackingUrl(ttn: string): string {
  return `https://novaposhta.ua/tracking/${encodeURIComponent(ttn)}`
}

// Короткий номер для людей: перші 8 символів uuid
export function shortOrderId(id: string): string {
  return id.slice(0, 8)
}
