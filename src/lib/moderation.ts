// Подсказки для модерации: ищем в тексте анкеты попытки оставить контакты в обход сайта.
// Это только подсветка для администратора, решение всё равно принимает человек.

const CHECKS: { label: string; re: RegExp }[] = [
  { label: 'ссылка', re: /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|ru|es|net|org|me|io|link|site|online|shop|app|info|ua|by|kz)\b/i },
  { label: 't.me / Telegram', re: /t\.me\/|telegram|телеграм|телега|(^|[^а-яё])тг([^а-яё]|$)|\btg\b/i },
  { label: 'Instagram', re: /instagram|instagr\.am|инстаграм|инста|\binsta\b|\big\b/i },
  { label: 'WhatsApp / Viber', re: /whats\s?app|wa\.me|вотсап|ватсап|viber|вайбер/i },
  { label: '@ник', re: /(^|[\s(])@[a-z0-9_.]{3,}/i },
  { label: 'номер телефона', re: /(\+?\d[\s\-().]*){9,}/ },
  { label: 'e-mail', re: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i },
]

export function findContactFlags(...texts: (string | null | undefined)[]): string[] {
  const text = texts.filter(Boolean).join('\n')
  if (!text) return []
  return CHECKS.filter((c) => c.re.test(text)).map((c) => c.label)
}

export const MODERATION_FIELD_LABELS: Record<string, string> = {
  full_name: 'Имя',
  category: 'Категория',
  price: 'Цена',
  description: 'Описание',
  bio: 'О себе',
  avatar_url: 'Фото профиля',
  gallery: 'Галерея',
  portfolio_images: 'Портфолио',
  phone: 'Телефон',
  location: 'Город',
}
