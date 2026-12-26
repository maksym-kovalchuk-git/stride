import type { Gender, Season } from './types'

// Допустимі значення — ті самі, що в check-обмеженнях products.season (0003) і products.gender (0024).
// Головне правило в базі; тут копія для форм, zod і фільтрів каталогу

export const PRODUCT_SEASONS = ['spring_summer', 'demi_season', 'winter', 'all_season'] as const satisfies readonly Season[]

export const PRODUCT_GENDERS = ['male', 'female', 'unisex', 'kids'] as const satisfies readonly Gender[]

// Унісекс підходить і чоловікам, і жінкам, тож потрапляє в обидва фільтри
export const GENDER_FILTER_MATCHES: Record<Gender, Gender[]> = {
  male: ['male', 'unisex'],
  female: ['female', 'unisex'],
  unisex: ['unisex'],
  kids: ['kids'],
}

export const SEASON_LABELS: Record<Season, string> = {
  spring_summer: 'Весна-літо',
  demi_season: 'Демісезон',
  winter: 'Зима',
  all_season: '4 сезони',
}

export const GENDER_LABELS: Record<Gender, string> = {
  male: 'Чоловіча',
  female: 'Жіноча',
  unisex: 'Унісекс',
  kids: 'Дитяча',
}
