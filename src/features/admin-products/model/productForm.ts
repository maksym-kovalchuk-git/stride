import { z } from 'zod'

import { PRODUCT_GENDERS, PRODUCT_SEASONS } from '@/entities/product/model/attributes'
import { SLUG_FORMAT_MESSAGE, SLUG_PATTERN } from '@/shared/lib/slug'

// Порожнє поле форми — null у базі, а не порожній рядок
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)

// Порожній select — «не вказано»
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.enum(values), z.literal('').transform(() => null)])

export const productFormSchema = z.object({
  // Немає id — створення, є — редагування.
  // z.guid(), а не z.uuid(): zod 4 у uuid() вимагає версію й варіант за RFC 9562, а засіяні вручну
  // id (11111111-1111-…) Postgres приймає, але zod відкинув би. guid() — лише формат 8-4-4-4-12
  id: z.union([z.guid(), z.literal('').transform(() => null)]),
  name: z.string().trim().min(1, 'Вкажіть назву.').max(200, 'Назва задовга (до 200 символів).'),
  slug: z
    .string()
    .trim()
    .min(1, 'Вкажіть slug.')
    .max(120, 'Slug задовгий (до 120 символів).')
    .regex(SLUG_PATTERN, SLUG_FORMAT_MESSAGE),
  // Опис рендериться як Markdown на сторінці товару
  description: optionalText(5000),
  // Рядком, а не z.coerce.number(): numeric(10,2) — не більше двох знаків після коми, і кому
  // з української розкладки теж приймаємо
  base_price: z
    .string()
    .trim()
    .regex(/^\d{1,8}([.,]\d{1,2})?$/, 'Ціна: число з не більше ніж двома знаками після коми.')
    .transform((value) => Number(value.replace(',', '.')))
    .refine((value) => value > 0, 'Ціна має бути більшою за нуль.'),
  // Обов'язкові, хоч у схемі колонки nullable: каталог показує бренд і категорію кожного товару
  brand_id: z.guid('Виберіть бренд.'),
  category_id: z.guid('Виберіть категорію.'),
  material: optionalText(100),
  season: optionalEnum(PRODUCT_SEASONS),
  gender: optionalEnum(PRODUCT_GENDERS),
  // Чекбокс: у FormData є лише коли відмічений
  is_active: z.boolean(),
})

export type ProductFormValues = {
  id: string
  name: string
  slug: string
  description: string
  base_price: string
  brand_id: string
  category_id: string
  material: string
  season: string
  gender: string
  is_active: boolean
}

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  id: '',
  name: '',
  slug: '',
  description: '',
  base_price: '',
  brand_id: '',
  category_id: '',
  material: '',
  season: '',
  gender: '',
  // Новий товар — прихований, поки адмін не додасть варіанти й залишки
  is_active: false,
}

// Результат серверної дії для useActionState. Тип живе тут, бо файл з 'use server'
// може експортувати лише async-функції
export type SaveProductState = { kind: 'idle' } | { kind: 'ok' } | { kind: 'error'; message: string }
