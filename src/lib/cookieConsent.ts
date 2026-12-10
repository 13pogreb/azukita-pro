// Согласие на cookie статистики (Google Analytics). Закон ЕС и Испании (LSSI, art. 22):
// без согласия посетителя аналитику не загружаем.
export const CONSENT_KEY = 'azukita-cookie-consent'
export const CONSENT_EVENT = 'azukita-cookie-consent'
export type Consent = 'granted' | 'denied' | null

export function readConsent(): Consent {
  try {
    const v = window.localStorage.getItem(CONSENT_KEY)
    return v === 'granted' || v === 'denied' ? v : null
  } catch {
    return null
  }
}

export function saveConsent(v: 'granted' | 'denied') {
  try {
    window.localStorage.setItem(CONSENT_KEY, v)
  } catch {}
  window.dispatchEvent(new Event(CONSENT_EVENT))
}
