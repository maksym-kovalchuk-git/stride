// slug — частина адреси (/product/<slug>, ?brand=<slug>, ?color=<slug>):
// лише латиниця в нижньому регістрі, цифри й одинарні дефіси
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const SLUG_FORMAT_MESSAGE = 'Slug: лише латинські малі літери, цифри й дефіси між ними.'

// Транслітерація за спрощеною національною системою (КМУ 2010) — лише щоб запропонувати slug;
// адмін може його змінити
const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y',
  і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's',
  т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu',
  я: 'ia', "'": '', '’': '', ʼ: '',
}

export function slugify(name: string, maxLength = 120): string {
  return [...name.toLowerCase()]
    .map((char) => TRANSLIT[char] ?? char)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/, '')
}
