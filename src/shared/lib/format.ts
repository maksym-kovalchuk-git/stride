// Форматування дат і сум для інтерфейсу

// Часовий пояс явно: на Vercel сервер працює в UTC, і без нього дати зсунуться на 2–3 години
const dateTimeFormat = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'Europe/Kyiv',
  dateStyle: 'short',
  timeStyle: 'short',
})

export function formatDateTime(value: string): string {
  return dateTimeFormat.format(new Date(value))
}

// З секундами — для журналу дій: кілька подій за одну хвилину (вхід і зміни одразу після)
// інакше мали б однаковий час
const dateTimeSecondsFormat = new Intl.DateTimeFormat('uk-UA', {
  timeZone: 'Europe/Kyiv',
  dateStyle: 'short',
  timeStyle: 'medium',
})

export function formatDateTimeSeconds(value: string): string {
  return dateTimeSecondsFormat.format(new Date(value))
}

// numeric з PostgREST приходить числом; Number() — на випадок рядка
export function formatMoney(value: number | string): string {
  return `${Number(value).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} грн`
}
