import type { Gender, Season } from './types'

// Допустимі значення — ті самі, що в check-обмеженнях products.season (0003) і products.gender (0004).
// Головне правило в базі; тут копія для форм і zod

export const PRODUCT_SEASONS = ['spring_summer', 'demi_season', 'winter', 'all_season'] as const satisfies readonly Season[]

export const PRODUCT_GENDERS = ['male', 'female', 'kids'] as const satisfies readonly Gender[]

export const SEASON_LABELS: Record<Season, string> = {
  spring_summer: 'Весна-літо',
  demi_season: 'Демісезон',
  winter: 'Зима',
  all_season: '4 сезони',
}

export const GENDER_LABELS: Record<Gender, string> = {
  male: 'Чоловіча',
  female: 'Жіноча',
  kids: 'Дитяча',
}
