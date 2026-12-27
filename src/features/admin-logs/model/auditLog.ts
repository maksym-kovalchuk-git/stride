import { z } from 'zod'

// Журнал дій (audit_log, 0026): підписи, фільтри з адреси, розмір сторінки

export const AUDIT_PAGE_SIZE = 50

export const AUDIT_ENTITIES = [
  'products',
  'product_variants',
  'product_images',
  'brands',
  'categories',
  'colors',
  'orders',
  'profiles',
  'auth',
] as const
export type AuditEntity = (typeof AUDIT_ENTITIES)[number]

export const ENTITY_LABELS: Record<AuditEntity, string> = {
  products: 'Товар',
  product_variants: 'Варіант',
  product_images: 'Фото',
  brands: 'Бренд',
  categories: 'Категорія',
  colors: 'Колір',
  orders: 'Замовлення',
  profiles: 'Профіль',
  auth: 'Вхід',
}

export const ACTOR_KINDS = ['admin', 'customer', 'guest', 'system'] as const
export type ActorKind = (typeof ACTOR_KINDS)[number]

export const ACTOR_KIND_LABELS: Record<ActorKind, string> = {
  admin: 'Адмін',
  customer: 'Покупець',
  guest: 'Гість',
  system: 'Система',
}

// Дії: тригери 0026 і logAuthEvent
export const AUDIT_ACTIONS = [
  'insert',
  'update',
  'delete',
  'order_created',
  'status_changed',
  'payment_status_changed',
  'ttn_changed',
  'profile_updated',
  'login',
  'login_failed',
  'signup',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const ACTION_LABELS: Record<AuditAction, string> = {
  insert: 'Створено',
  update: 'Змінено',
  delete: 'Видалено',
  order_created: 'Замовлення створено',
  status_changed: 'Статус',
  payment_status_changed: 'Оплата',
  ttn_changed: 'ТТН',
  profile_updated: 'Профіль',
  login: 'Вхід',
  login_failed: 'Невдалий вхід',
  signup: 'Реєстрація',
}

// Події замовлення з форматом {old, new}: яке поле змінилось
export const ORDER_FIELD_BY_ACTION: Partial<Record<AuditAction, string>> = {
  status_changed: 'статус',
  payment_status_changed: 'оплата',
  ttn_changed: 'ТТН',
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

// Адресу може змінити будь-хто: значення не зі списку чи кривий формат — фільтра немає,
// а не помилка (як фільтр статі в каталозі)
const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined)

export const auditFilterSchema = z.object({
  entity: optional(z.enum(AUDIT_ENTITIES)),
  entity_id: optional(z.string().trim().min(1).max(100)),
  actor_kind: optional(z.enum(ACTOR_KINDS)),
  action: optional(z.enum(AUDIT_ACTIONS)),
  from: optional(z.string().regex(DATE)),
  to: optional(z.string().regex(DATE)),
  // Курсор: id останнього рядка попередньої сторінки
  before: optional(z.coerce.number().int().positive()),
})

export type AuditFilters = z.infer<typeof auditFilterSchema>
