// Номера Google Analytics / Google Ads попадают в скрипт на каждой странице,
// поэтому принимаем только их точный формат — никакого другого текста.
export const GA_ID_RE = /^G-[A-Z0-9]{4,20}$/
export const ADS_ID_RE = /^AW-[0-9]{4,20}$/

export function cleanGaId(value: unknown): string | null {
  const id = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return GA_ID_RE.test(id) ? id : null
}

export function cleanAdsId(value: unknown): string | null {
  const id = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return ADS_ID_RE.test(id) ? id : null
}
