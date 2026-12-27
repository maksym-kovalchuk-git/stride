// Межі доби за київським часом для фільтра дат журналу. Поле <input type="date"> дає
// «2026-03-29», і адмін має на увазі київську добу, а не UTC: інакше записи після 22:00
// чи 21:00 (залежно від літнього часу) потрапили б в іншу дату

const offsetFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Kyiv', timeZoneName: 'longOffset' })

// Зсув Києва від UTC у хвилинах у заданий момент: +120 узимку, +180 улітку
function kyivOffsetMinutes(at: Date): number {
  const name = offsetFormat.formatToParts(at).find((part) => part.type === 'timeZoneName')?.value ?? 'GMT'
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name)
  if (!match) return 0
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return match[1] === '-' ? -minutes : minutes
}

// Початок київської доби в UTC (ISO). Зсув беремо в момент «північ UTC мінус 2 години» —
// це київські 00:00 узимку чи 01:00 улітку, тобто ще та сама доба й той самий зсув, що опівночі.
// Не в полудень: у день переходу на літній час (остання неділя березня, 03:00) опівночі ще
// зимовий зсув, а в полудень уже літній
export function kyivDayStartIso(date: string, addDays = 0): string {
  const [year, month, day] = date.split('-').map(Number)
  const utcMidnight = Date.UTC(year, month - 1, day + addDays)
  const offset = kyivOffsetMinutes(new Date(utcMidnight - 2 * 3_600_000))
  return new Date(utcMidnight - offset * 60_000).toISOString()
}
