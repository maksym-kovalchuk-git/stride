// Обмеження фото товару — спільні для клієнта (швидка перевірка, щоб не чекати сервер)
// і серверної дії (справжня перевірка)

// Як product_images_position_range (0023): позиції 0..7
export const MAX_IMAGES_PER_COLOR = 8

// Файл, що приходить на сервер (уже зменшений у браузері). Ліміт тіла server actions — 5mb
// (next.config.ts), на Vercel — ~4,5 МБ на запит; 4 МБ — із запасом на multipart.
// Сервер перевіряє цей ліміт сам: не довіряє тому, що клієнт щось зменшив
export const MAX_IMAGE_FILE_BYTES = 4 * 1024 * 1024

// Оригінал, який адмін вибирає в браузері. Лише щоб браузер не відкривав гігантські файли:
// перед відправкою фото зменшується (downscaleImage) і вкладається в MAX_IMAGE_FILE_BYTES
export const MAX_ORIGINAL_FILE_BYTES = 25 * 1024 * 1024

export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type ImageActionResult = { kind: 'ok' } | { kind: 'error'; message: string }
