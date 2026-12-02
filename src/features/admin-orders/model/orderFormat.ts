// Підписи й форматування для сторінок адмінки замовлень (список і деталі)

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

// Скасоване, але оплачене: гроші треба повернути вручну (див. «Відомі ризики» в README)
export function needsRefund(order: { status: string; liqpay_status: string | null }): boolean {
  return order.status === 'cancelled' && order.liqpay_status === 'success'
}

// Часовий пояс явно: на Vercel сервер працює в UTC, і без нього дати зсунуться на 2–3 години
const dateTimeFormat = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'Europe/Kyiv',
  dateStyle: 'short',
  timeStyle: 'short',
})

export function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value))
}

// numeric з PostgREST приходить числом; Number() — на випадок рядка
export function formatMoney(value: number | string): string {
  return `${Number(value).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} грн`
}

// Сторінка відстеження на сайті Нової Пошти. ttn з бази — лише 14 цифр (check у 0017),
// encodeURIComponent — про всяк випадок, якщо формат колись розшириться
export function novaPoshtaTrackingUrl(ttn: string): string {
  return `https://novaposhta.ua/tracking/${encodeURIComponent(ttn)}`
}

export function shortOrderId(id: string): string {
  return id.slice(0, 8)
}
