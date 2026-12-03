import { z } from 'zod'

// Зміна залишку через admin_adjust_stock (0018): лише різницею, з журналом.
// Схема повторює перевірки функції, щоб адмін отримав зрозумілий текст ще до запиту;
// остаточно вирішує база

export const STOCK_MOVEMENT_KINDS = ['arrival', 'correction'] as const
export type StockMovementKind = (typeof STOCK_MOVEMENT_KINDS)[number]

export const STOCK_MOVEMENT_KIND_LABELS: Record<StockMovementKind, string> = {
  arrival: 'Прихід',
  correction: 'Коригування',
}

export const adjustStockSchema = z
  .object({
    productId: z.guid(),
    variantId: z.guid(),
    kind: z.enum(STOCK_MOVEMENT_KINDS, 'Виберіть тип руху.'),
    // Ціле зі знаком; до 5 цифр — щоб не вийти за integer і не прийняти помилкове 1000000
    delta: z
      .string()
      .trim()
      .regex(/^-?\d{1,5}$/, 'Кількість — ціле число, як-от 10 або -2.')
      .transform(Number)
      .refine((value) => value !== 0, 'Кількість не може бути нулем.'),
    reason: z
      .string()
      .trim()
      .max(500, 'Причина задовга (до 500 символів).')
      .transform((value) => value || null),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'arrival' && value.delta < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['delta'],
        message: 'Прихід — лише додатне число. Щоб списати, виберіть «Коригування».',
      })
    }
    if (value.kind === 'correction' && value.reason === null) {
      ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Для коригування вкажіть причину.' })
    }
  })

// Результат дії для useActionState: при успіху — новий залишок, який повернула функція
export type AdjustStockState =
  | { kind: 'idle' }
  | { kind: 'ok'; stock: number }
  | { kind: 'error'; message: string }
