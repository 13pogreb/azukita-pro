// Narrow, first-party calendar formats. No scraping of social accounts, no credentials,
// no image reuse, no arbitrary link crawling. The caller still uses safeFetchText.
export type FeaturedSource = 'vbspaces' | 'chaika'
export function featuredSource(raw: string | null): FeaturedSource | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null
    const host = u.hostname.replace(/^www\./, '')
    if (host === 'vbspaces.com' && /^\/es\/eventos\/?$/.test(u.pathname)) return 'vbspaces'
    if (host === 'chaika.org' && /^\/(?:ru\/)?events\/?$/.test(u.pathname)) return 'chaika'
  } catch { /* invalid address */ }
  return null
}

const entities: Record<string,string> = {'&nbsp;':' ','&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>'}
const decode = (s: string) => s.replace(/&(?:nbsp|amp|quot|apos|lt|gt|#39);/gi, (v) => (entities[v.toLowerCase()] || v))
const clean = (s: string) => decode(s.replace(/<(script|style|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim()
const attr = (s: string, key: string) => new RegExp('(?:^|\\s)' + key + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')','i').exec(s)?.slice(1).find(Boolean)
function https(raw: string | undefined, base: string) {
  try {
    const u = new URL(decode(raw || ''), base)
    if (!raw || u.protocol !== 'https:' || u.username || u.password || u.port || u.href.length > 800) return null
    return u.href
  } catch { return null }
}
const months: Record<string, number> = {
  january:1, enero:1, february:2, febrero:2, march:3, marzo:3, april:4, abril:4,
  may:5, mayo:5, june:6, junio:6, july:7, julio:7, august:8, agosto:8,
  september:9, septiembre:9, october:10, octubre:10, november:11, noviembre:11, december:12, diciembre:12,
}
export function venueDate(raw: string): string | null {
  const match = /\b(\d{1,2})\s+de\s+([a-z]+)\s+de\s+(\d{4})\b/i.exec(raw)
  if (!match) return null
  const d = Number(match[1]), m = months[match[2].toLowerCase()], y = Number(match[3])
  if (!m || y < 2020 || y > 2100 || d < 1 || d > new Date(Date.UTC(y,m,0)).getUTCDate()) return null
  return `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`
}

export interface VenueListing {
  id: string
  title: string
  date: string
  time: string | null
  pageUrl: string
  ticketUrl: string | null
  price: number | null
  language: string | null
  status: 'scheduled' | 'cancelled' | 'postponed' | 'rescheduled'
  categoryHint: string
  excerpt: string
}
export function parseVbSpaces(html: string): VenueListing[] {
  // Official list: div id=e425, first strong is date, first h2/a is title/detail.
  const chunks = html.split(/<div\b[^>]*\bid\s*=\s*["'](e\d+)["'][^>]*>/gi)
  const out: VenueListing[] = []
  for (let i=1; i+1<chunks.length; i+=2) {
    const id=chunks[i], card=chunks[i+1]
    const date=venueDate(clean(/<strong\b[^>]*>([\s\S]*?)<\/strong>/i.exec(card)?.[1] || ''))
    const head=/<h2\b[^>]*>\s*<a\b([^>]*)>([\s\S]*?)<\/a>\s*<\/h2>/i.exec(card)
    const title=clean(head?.[2] || '')
    const pageUrl=https(head ? attr(head[1],'href') : undefined,'https://www.vbspaces.com/')
    if (!date || title.length < 2 || !pageUrl || new URL(pageUrl).hostname !== 'www.vbspaces.com') continue
    // Strip anything after ticket link to avoid collecting other page contents.
    const buy=[...card.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].find(a=>/^(?:comprar entradas|buy tickets|entradas)$/i.test(clean(a[2])))
    let ticketUrl=https(buy ? attr(buy[1],'href') : undefined,'https://www.vbspaces.com/')
    if(ticketUrl && /(^|\.)(instagram\.com|facebook\.com|t\.me|twitter\.com|x\.com)$/i.test(new URL(ticketUrl).hostname)) ticketUrl=null
    const body=clean(card.slice(head!.index + head![0].length, buy?.index ?? card.length))
    const times=[...body.matchAll(/(?:\bhora\s*:\s*|\bstart at\s*|\bat\s+|\bVB Spaces\s*,\s*|\b\d{1,2}\s+de\s+[a-z]+\s+de\s+\d{4}\s*,?\s*)([01]?\d|2[0-3]):([0-5]\d)\b/gi)]
    const unique=[...new Set(times.map(m=>m[1].padStart(2,'0')+':'+m[2]))]
    const priceRaw=/(?:desde|from|от)\s+(\d{1,4}(?:[.,]\d{1,2})?)\s*€/i.exec(body)?.[1]
    const lang=/(?:idioma del evento|event language|язык мероприятия)\s*:\s*(ruso|ucraniano|español|inglés|russian|ukrainian|spanish|english|русский|украинский)/i.exec(body)?.[1]?.toLowerCase()
    const languages: Record<string,string> = {ruso:'Русский',russian:'Русский',русский:'Русский',ucraniano:'Украинский',ukrainian:'Украинский',украинский:'Украинский',español:'Испанский',spanish:'Испанский',inglés:'Английский',english:'Английский'}
    const language=lang ? (languages[lang] || null) : null
    const status=/\b(?:cancelado|cancelada|cancelled|canceled)\b|(?:концерт|мероприятие) отмен[её]н/i.test(body) ? 'cancelled'
      : /переносе? (?:запланированных |концерт)|aplazad[oa]|postponed/i.test(body) ? 'postponed' : 'scheduled'
    // Keep a short internal excerpt only. No posters, no copied public descriptions.
    out.push({id,title:title.slice(0,200),date,time:unique.length===1 ? unique[0] : null,pageUrl,ticketUrl,price:priceRaw?Number(priceRaw.replace(',','.')):null,language,status,categoryHint:body.slice(0,1000),excerpt:body.slice(0,280)})
  }
  return out
}

export function chaikaDetails(html: string, limit = 8): string[] {
  const urls = new Set<string>()
  const local = /(?:^|[^\p{L}])(?:alicante|alacant|torrevieja|benidorm|valencia|elche|orihuela|guardamar|calpe|denia|altea|alicant[eé]|аликанте|торревьеха|бенидорм|валенсия)(?:[^\p{L}]|$)/iu
  function walk(value: unknown, depth=0) {
    if (!value || typeof value !== 'object' || depth>10 || urls.size>=limit) return
    if (Array.isArray(value)) { for (const child of value) walk(child,depth+1); return }
    const o=value as Record<string,unknown>
    if (o['@type']==='ListItem' && o.item && typeof o.item==='object') {
      const item=o.item as Record<string,unknown>
      if (typeof item.name==='string' && local.test(item.name) && typeof item.url==='string') {
        const url=https(item.url,'https://chaika.org/')
        if (url) {
          const u=new URL(url)
          if (u.hostname==='chaika.org' && /^\/(?:ru\/)?event\/[a-z0-9-]+\/?$/i.test(u.pathname)) urls.add(u.origin+u.pathname)
        }
      }
    }
    for (const child of Object.values(o)) walk(child,depth+1)
  }
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { walk(JSON.parse(m[1])) } catch { /* malformed structured data */ }
  }
  return [...urls].slice(0,limit)
}


// Only the existing, empty Alicante city source switches to the documented open-data API.
// This preserves the source's ID and settings, and does not change all other ICS feeds.
export function livesicAlicanteApi(raw: string | null, days: number, limit: number, now = new Date()): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    if (u.origin !== 'https://livesic.com' || u.pathname !== '/agenda.ics' || u.username || u.password || u.searchParams.size !== 1 || !['Alicante','Alicante/Alacant'].includes(u.searchParams.get('municipio') || '')) return null
    const api = new URL('https://livesic.com/api/opendata/v1/eventos')
    api.searchParams.set('municipio','Alicante/Alacant')
    api.searchParams.set('hasta',new Date(now.getTime()+Math.max(1,days)*86400000).toISOString().slice(0,10))
    api.searchParams.set('limite',String(Math.max(1,Math.min(100,Math.floor(limit)))))
    return api.href
  } catch { return null }
}

export type LivesicListing = { id: string; title: string; description: string; start: string; end: string | null; city: string; province: string; venue: string | null; address: string | null; organizer: string | null; sourceUrl: string; ticketUrl: string | null; free: boolean | null; price: number | null; currency: string; categoryHint: string }
const record = (v: unknown): Record<string,unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string,unknown> : {}
const stringValue = (v: unknown) => typeof v === 'string' ? clean(v) : ''
const isoDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null
export function parseLivesicAlicante(raw: string): LivesicListing[] {
  const root = record(JSON.parse(raw))
  if (!Array.isArray(root.datos)) throw new Error('Livesic: неожиданный формат открытых данных')
  if (!stringValue(record(root.licencia).nombre).includes('CC BY 4.0')) throw new Error('Livesic: не подтверждена лицензия CC BY 4.0')
  const result: LivesicListing[] = []
  for(const entry of root.datos.slice(0,100)) {
    const e=record(entry), venue=record(e.sala), artist=record(e.artista), promoter=record(e.promotora)
    const id=typeof e.id==='number' && Number.isSafeInteger(e.id) && e.id>0 ? String(e.id) : ''
    const title=stringValue(e.titulo).slice(0,200), start=isoDate(e.fecha_inicio), end=isoDate(e.fecha_fin)
    const city=stringValue(venue.municipio), province=stringValue(venue.provincia)
    const sourceUrl=https(typeof e.url==='string' ? e.url : undefined,'https://livesic.com/')
    if(!id || !title || !start || !sourceUrl || new URL(sourceUrl).hostname!=='livesic.com' || !new URL(sourceUrl).pathname.startsWith('/evento/') || !/^alicante(?:\/alacant)?$/i.test(city)) continue
    const priceRaw=typeof e.precio==='number' || typeof e.precio==='string' ? String(e.precio).trim() : ''
    const amount=/^\d{1,5}(?:[.,]\d{1,2})?$/.test(priceRaw)?Number(priceRaw.replace(',','.')):null
    const free=typeof e.gratis==='boolean' ? e.gratis : null
    result.push({id,title,description:stringValue(e.descripcion).slice(0,1000),start,end:end && end>start?end:null,city,province,venue:stringValue(venue.nombre).slice(0,200)||null,address:stringValue(venue.direccion).slice(0,300)||null,organizer:stringValue(promoter.nombre).slice(0,200)||null,sourceUrl,ticketUrl:https(typeof e.entradas_url==='string' ? e.entradas_url : undefined,'https://livesic.com/'),free,price:free || (stringValue(e.moneda) && stringValue(e.moneda)!=='EUR') ? null : amount,currency:'EUR',categoryHint:[stringValue(artist.tipo),stringValue(artist.disciplina),stringValue(artist.genero),stringValue(e.publico)].join(' ')})
  }
  return result
}
