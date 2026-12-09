// Обмеження фото товару — спільні для клієнта (швидка перевірка, щоб не чекати сервер)
// і серверної дії (справжня перевірка)

// Як product_images_position_range (0023): позиції 0..7
export const MAX_IMAGES_PER_COLOR = 8

// Оригінал до обробки. Ліміт тіла server actions — 5mb (next.config.ts), із запасом на multipart
export const MAX_IMAGE_FILE_BYTES = 4 * 1024 * 1024

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type ImageActionResult = { kind: 'ok' } | { kind: 'error'; message: string }
