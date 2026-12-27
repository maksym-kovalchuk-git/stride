import { z } from 'zod'

import { SLUG_FORMAT_MESSAGE, SLUG_PATTERN } from '@/shared/lib/slug'

// Довідники каталогу: бренди, категорії, кольори. Таблиці й політики — 0001/0002 (brands,
// categories) і 0019/0021 (colors); запис — під RLS ("Admins can manage …")

export const DICTIONARY_KINDS = ['brands', 'categories', 'colors'] as const
export type DictionaryKind = (typeof DICTIONARY_KINDS)[number]

export const DICTIONARY_TITLES: Record<DictionaryKind, string> = {
  brands: 'Бренди',
  categories: 'Категорії',
  colors: 'Кольори',
}

export type DictionaryEntry = {
  id: string
  name: string
  slug: string
  // Лише в кольорів; null — не задано
  hex: string | null
}

// colors.name: check у 0019 — до 50 символів. У brands і categories обмеження в базі немає,
// беремо із запасом для назви бренду. Ті самі числа — maxLength у формах і довжина slugify
export const NAME_MAX: Record<DictionaryKind, number> = { brands: 100, categories: 100, colors: 50 }
export const SLUG_MAX = 60
// #rrggbb
export const HEX_LENGTH = 7

const nameSchema = (kind: DictionaryKind) =>
  z
    .string()
    .trim()
    .min(1, 'Вкажіть назву.')
    .max(NAME_MAX[kind], `Назва задовга (до ${NAME_MAX[kind]} символів).`)

const slugSchema = z
  .string()
  .trim()
  .min(1, 'Вкажіть slug.')
  .max(SLUG_MAX, `Slug задовгий (до ${SLUG_MAX} символів).`)
  .regex(SLUG_PATTERN, SLUG_FORMAT_MESSAGE)

// Порожнє поле — null (кольору без кружечка). Малими літерами, як вимагає colors.hex (0019):
// #FFFFFF і #ffffff інакше були б різними значеннями
const hexSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => value === '' || /^#[0-9a-f]{6}$/.test(value), 'Колір: формат #rrggbb, наприклад #1a2b3c.')
  .transform((value) => value || null)

const kindSchema = z.enum(DICTIONARY_KINDS, 'Невідомий довідник.')

// Схема залежить від довідника (ліміт назви, hex лише в кольорів), тож kind розбираємо першим
export function parseCreate(formData: FormData) {
  const kind = kindSchema.safeParse(formData.get('kind'))
  if (!kind.success) return kind
  return z
    .object({
      kind: kindSchema,
      name: nameSchema(kind.data),
      slug: slugSchema,
      hex: kind.data === 'colors' ? hexSchema : z.null(),
    })
    .safeParse({
      kind: kind.data,
      name: formData.get('name'),
      slug: formData.get('slug'),
      hex: kind.data === 'colors' ? (formData.get('hex') ?? '') : null,
    })
}

// Slug після створення не змінюється: він в адресах фільтрів каталогу (?brand=…, ?color=…)
export function parseUpdate(formData: FormData) {
  const kind = kindSchema.safeParse(formData.get('kind'))
  if (!kind.success) return kind
  return z
    .object({
      kind: kindSchema,
      id: z.guid('Некоректний запис.'),
      name: nameSchema(kind.data),
      hex: kind.data === 'colors' ? hexSchema : z.null(),
    })
    .safeParse({
      kind: kind.data,
      id: formData.get('id'),
      name: formData.get('name'),
      hex: kind.data === 'colors' ? (formData.get('hex') ?? '') : null,
    })
}

// Видалення: лише довідник і id. Чи використовується запис, не перевіряємо — відповість
// зовнішній ключ (23503)
export const deleteEntrySchema = z.object({
  kind: kindSchema,
  id: z.guid('Некоректний запис.'),
})

// Підписи в однині — для confirm і повідомлень
export const DICTIONARY_ENTRY_LABELS: Record<DictionaryKind, string> = {
  brands: 'бренд',
  categories: 'категорію',
  colors: 'колір',
}

// Результат серверної дії для useActionState. Тип живе тут, бо файл з 'use server'
// може експортувати лише async-функції
export type DictionaryActionState = { kind: 'idle' } | { kind: 'ok' } | { kind: 'error'; message: string }
