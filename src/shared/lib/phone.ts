import { z } from 'zod'

// Український мобільний у форматі +380XXXXXXXXX — одна схема для оформлення замовлення й профілю,
// щоб формат телефону в замовленні й у профілі не розійшовся
export const PHONE_PLACEHOLDER = '+380XXXXXXXXX'

export const phoneSchema = z.string().regex(/^\+380\d{9}$/, `Формат: ${PHONE_PLACEHOLDER}`)
