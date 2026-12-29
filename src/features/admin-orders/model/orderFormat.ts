// Адмінське про замовлення. Спільні підписи й форматування — в entities/order/model/orderFormat
import { isRefundDue } from '@/entities/order/model/orderFormat'

// Скасоване, але оплачене: адміну — повернути кошти вручну. Умова спільна з кабінетом покупця
export function needsRefund(order: { status: string; liqpay_status: string | null }): boolean {
  return isRefundDue(order)
}
