// Куди повернути після входу. Лише внутрішній шлях: інакше /login?next=https://evil.com
// після входу відправив би користувача на чужий сайт (відкритий редирект).
// //evil.com і /\evil.com браузер теж трактує як інший домен — їх відсікаємо.
// \ і керівні символи — будь-де в рядку: браузер вирізає з адреси табуляцію й перенос рядка,
// тож /<tab>/evil.com стає //evil.com, а \ він читає як /
export function safeRedirectPath(next: unknown, fallback = '/'): string {
  if (typeof next !== 'string') return fallback
  if (!next.startsWith('/') || next.startsWith('//')) return fallback
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback
  return next
}
