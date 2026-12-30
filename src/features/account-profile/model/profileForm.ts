import { z } from 'zod'

import { phoneSchema } from '@/shared/lib/phone'

export const FULL_NAME_MAX = 100

// Профіль покупця: ім'я обов'язкове, телефон — ні (на відміну від замовлення).
// Ім'я — після trim: рядок із самих пробілів — помилка, а не порожнє ім'я.
// Телефон — та сама схема, що при оформленні; порожнє поле → null
export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Введіть ім'я")
    .max(FULL_NAME_MAX, `Ім'я — до ${FULL_NAME_MAX} символів`),
  phone: z
    .string()
    .trim()
    .transform((value) => (value === '' ? null : value))
    .pipe(phoneSchema.nullable()),
})

export type ProfileActionState = { kind: 'idle' } | { kind: 'ok' } | { kind: 'error'; message: string }
