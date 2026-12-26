import { z } from 'zod'

import { PRODUCT_GENDERS, PRODUCT_SEASONS } from '@/entities/product/model/attributes'

// slug — частина адреси /product/<slug>: лише латиниця в нижньому регістрі, цифри й одинарні дефіси
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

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
    .regex(SLUG_PATTERN, 'Slug: лише латинські малі літери, цифри й дефіси між ними.'),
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

// Транслітерація за спрощеною національною системою (КМУ 2010) — лише щоб запропонувати slug;
// адмін може його змінити
const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y',
  і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's',
  т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu',
  я: 'ia', "'": '', '’': '', ʼ: '',
}

export function slugify(name: string): string {
  return [...name.toLowerCase()]
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/, '')
}
