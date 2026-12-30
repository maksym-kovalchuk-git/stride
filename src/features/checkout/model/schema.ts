import { z } from 'zod'

import { MAX_QUANTITY } from '@/shared/config/cart'
import { phoneSchema } from '@/shared/lib/phone'

export const schema = z.object({
  firstName: z.string().min(2, "Введіть ім'я").max(50, "Максимальна довжина імені - 50 символів"),
  lastName: z.string().min(2, "Введіть прізвище").max(50, "Максимальна довжина прізвища - 50 символів"),
  // Та сама схема, що в профілі (shared/lib/phone)
  phone: phoneSchema,
  paymentMethod: z.enum(['card_online', 'after_delivery'], { message: 'Виберіть спосіб оплати' }),
  cityRef: z.string().min(1, 'Виберіть місто'),
  warehouseRef: z.string().min(1, 'Виберіть відділення'),
})

export type CheckoutFormData = z.infer<typeof schema>

export const orderItemSchema = z.object({
  variant_id: z.uuid(),
  // Межа на рядок; сума по одному variant_id після злиття перевіряється в createOrder
  quantity: z.int().min(1).max(MAX_QUANTITY),
})

export const createOrderSchema = z.object({
  // Один UUID на спробу оформлення — повтор з ним повертає те саме замовлення
  idempotencyKey: z.uuid(),
  formData: schema,
  // cityName/warehouseName не приймаємо: сервер бере назви з Нової Пошти за ref (див. createOrder)
  items: z.array(orderItemSchema).min(1).max(50),
})

export type OrderItemInput = z.infer<typeof orderItemSchema>
export type CreateOrderInput = z.infer<typeof createOrderSchema>