// Адмінське про замовлення. Спільні підписи й форматування — в entities/order/model/orderFormat

// Скасоване, але оплачене: гроші треба повернути вручну (див. «Відомі ризики» в README)
export function needsRefund(order: { status: string; liqpay_status: string | null }): boolean {
  return order.status === 'cancelled' && order.liqpay_status === 'success'
}
