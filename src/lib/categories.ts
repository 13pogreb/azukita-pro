// Категории специалистов. value хранится в базе, label показывается в кабинете.
export const SPECIALIST_CATEGORIES = [
  { value: 'Ведущий', label: 'Ведущий / MC' },
  { value: 'DJ', label: 'DJ / Музыкант' },
  { value: 'Фотограф', label: 'Фотограф' },
  { value: 'Видеограф', label: 'Видеограф' },
  { value: 'Организатор', label: 'Организатор свадеб' },
  { value: 'Декоратор', label: 'Декоратор' },
  { value: 'Артист', label: 'Артист / Шоу' },
  { value: 'Кейтеринг', label: 'Кейтеринг' },
  { value: 'Кальянный кейтеринг', label: 'Кальянный кейтеринг' },
  { value: 'Прокат звука', label: 'Прокат звука' },
]

// В колонке profiles.category несколько категорий хранятся через запятую: "Ведущий, DJ"
export function parseCategories(value: string | null | undefined): string[] {
  if (!value) return []
  return value
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
}

export function joinCategories(list: string[]): string {
  return list.join(', ')
}
