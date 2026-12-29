// Черновик гостя: человек заполнил форму без входа, мы храним её в браузере и
// возвращаем после регистрации. Срок — 7 дней, чтобы старые данные не всплывали.
const TTL_MS = 7 * 24 * 60 * 60 * 1000

export function saveGuestDraft(key: string, data: Record<string, unknown>) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // localStorage может быть недоступен: форму просто придётся заполнить ещё раз
  }
}

export function readGuestDraft<T>(key: string): Partial<T> | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) || 'null') as { at?: number; data?: Partial<T> } | null
    if (!raw?.data || typeof raw.data !== 'object' || !raw.at) return null
    if (Date.now() - raw.at > TTL_MS) {
      clearGuestDraft(key)
      return null
    }
    return raw.data
  } catch {
    return null
  }
}

export function clearGuestDraft(key: string) {
  try {
    window.localStorage.removeItem(key)
  } catch {
    // не критично
  }
}
