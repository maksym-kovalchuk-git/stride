import { z } from 'zod'

// Варіант товару: розмір + колір + SKU + власна ціна.
// Розмір і колір незмінні (0020): інший розмір чи колір — це новий варіант, тож у схемі
// редагування їх немає взагалі. Якби їх приймали, база однаково відповіла б 42501,
// а адмін побачив би загальну помилку

const PRICE = /^\d{1,8}([.,]\d{1,2})?$/

// Порожнє поле (і самі пробіли) — немає власної ціни, діє базова ціна товару.
// Формат — як base_price у формі товару: numeric(10,2), кома теж підходить.
// Без z.union: коли не проходять усі гілки, zod 4 віддає першою загальну invalid_union
// («Invalid input»), а наші тексти лишаються вкладеними — адмін побачив би англійське повідомлення
const priceOverride = z
  .string()
  .trim()
  .refine((value) => value === '' || PRICE.test(value), 'Ціна: число з не більше ніж двома знаками після коми.')
  .transform((value) => (value === '' ? null : Number(value.replace(',', '.'))))
  .refine((value) => value === null || value > 0, 'Ціна має бути більшою за нуль.')

// Верхній регістр і лише латиниця, цифри, дефіси: ключ product_variants_sku_key чутливий до
// регістру, тож van-x1-41-blk і VAN-X1-41-BLK пройшли б обидва (та сама проблема, що з кольорами
// в 0019). Регекс не пускає пробіли й кирилицю: «С» і «C» на око однакові, а для бази різні
const sku = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, 'Вкажіть SKU.')
  .max(64, 'SKU задовгий (до 64 символів).')
  .regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, 'SKU: латинські літери, цифри й дефіси, як-от VAN-X1-42-BLK.')

// id — guid(), а не uuid(): засіяні вручну id не відповідають RFC-версії (див. productForm.ts)
export const createVariantSchema = z.object({
  productId: z.guid(),
  // numeric(3,1): до двох цифр і одна після коми — 42, 42.5
  size: z
    .string()
    .trim()
    .regex(/^\d{1,2}([.,]\d)?$/, 'Розмір: число, як-от 42 або 42.5.')
    .transform((value) => Number(value.replace(',', '.')))
    .refine((value) => value > 0, 'Розмір має бути більшим за нуль.'),
  colorId: z.guid('Виберіть колір.'),
  sku,
  priceOverride,
})

export const updateVariantSchema = z.object({
  productId: z.guid(),
  variantId: z.guid(),
  sku,
  priceOverride,
})

export const deleteVariantSchema = z.object({
  productId: z.guid(),
  variantId: z.guid(),
})

// Результат серверних дій для useActionState. Тип тут, бо файл з 'use server'
// може експортувати лише async-функції
export type VariantActionState = { kind: 'idle' } | { kind: 'ok' } | { kind: 'error'; message: string }
