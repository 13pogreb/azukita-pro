import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

// Безопасное скачивание внешних данных для импорта афиши (защита от SSRF):
//   * только https и стандартный порт;
//   * домен обязан быть в белом списке (таблица event_allowed_domains);
//   * запрещены IP-адреса вместо домена и домены, которые указывают во внутреннюю сеть;
//   * редиректы проверяются заново на каждом шаге (не больше 3);
//   * ограничены время ответа и размер (по умолчанию 10 секунд и 3 МБ).

export class SafeFetchError extends Error {}

const MAX_REDIRECTS = 3

function isPrivateIp(ip: string) {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number)
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    )
  }
  const v = ip.toLowerCase()
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7))
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('ff')
}

export function hostAllowed(host: string, allowed: string[]) {
  const h = host.toLowerCase().replace(/\.$/, '')
  return allowed.some((d) => h === d || h.endsWith('.' + d))
}

/** Проверяет адрес до запроса. Возвращает URL или бросает SafeFetchError. */
export async function assertSafeUrl(raw: string, allowed: string[]) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new SafeFetchError('Некорректный адрес')
  }
  if (url.protocol !== 'https:') throw new SafeFetchError('Разрешены только https-адреса')
  if (url.username || url.password) throw new SafeFetchError('Адрес с логином/паролем запрещён')
  if (url.port && url.port !== '443') throw new SafeFetchError('Нестандартный порт запрещён')
  if (isIP(url.hostname.replace(/^\[|\]$/g, ''))) throw new SafeFetchError('IP-адреса запрещены, нужен домен')
  if (!hostAllowed(url.hostname, allowed)) throw new SafeFetchError(`Домен ${url.hostname} не в списке разрешённых`)
  const addrs = await lookup(url.hostname, { all: true }).catch(() => [])
  if (addrs.length === 0) throw new SafeFetchError('Домен не найден')
  if (addrs.some((a) => isPrivateIp(a.address))) throw new SafeFetchError('Домен указывает во внутреннюю сеть')
  return url
}

export async function safeFetchText(
  raw: string,
  allowed: string[],
  opts: { timeoutMs?: number; maxBytes?: number; accept?: string } = {}
): Promise<{ text: string; contentType: string; finalUrl: string }> {
  const timeoutMs = opts.timeoutMs ?? 10_000
  const maxBytes = opts.maxBytes ?? 3 * 1024 * 1024
  const signal = AbortSignal.timeout(timeoutMs)
  let current = raw
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const url = await assertSafeUrl(current, allowed)
    const res = await fetch(url, {
      redirect: 'manual',
      signal,
      cache: 'no-store',
      headers: {
        'User-Agent': 'AzukitaEventsBot/1.0 (+https://azukita.pro/events)',
        Accept: opts.accept || 'application/json, application/xml, text/calendar, text/html;q=0.8, */*;q=0.5',
      },
    })
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location')
      if (!loc) throw new SafeFetchError(`Редирект без адреса (${res.status})`)
      current = new URL(loc, url).toString()
      continue
    }
    if (!res.ok) throw new SafeFetchError(`Источник ответил ${res.status}`)
    const declared = Number(res.headers.get('content-length') || 0)
    if (declared > maxBytes) throw new SafeFetchError('Ответ слишком большой')
    if (!res.body) return { text: '', contentType: res.headers.get('content-type') || '', finalUrl: url.toString() }
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) {
        await reader.cancel().catch(() => {})
        throw new SafeFetchError('Ответ слишком большой')
      }
      chunks.push(value)
    }
    const buf = Buffer.concat(chunks)
    return { text: buf.toString('utf8'), contentType: res.headers.get('content-type') || '', finalUrl: url.toString() }
  }
  throw new SafeFetchError('Слишком много редиректов')
}
