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

const pluralRules = new Intl.PluralRules('uk-UA')

// Кількість з відмінком: formatCount(2, { one: 'пара', few: 'пари', many: 'пар' }) → «2 пари».
// Категорії — з Intl.PluralRules (1, 21 → one; 2–4, 22–24 → few; 0, 5–20, 25 → many)
export function formatCount(count: number, forms: { one: string; few: string; many: string }): string {
  const category = pluralRules.select(count)
  const word = category === 'one' ? forms.one : category === 'few' ? forms.few : forms.many
  return `${count} ${word}`
}

// numeric з PostgREST приходить числом; Number() — на випадок рядка
export function formatMoney(value: number | string): string {
  return `${Number(value).toLocaleString('uk-UA', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} грн`
}
