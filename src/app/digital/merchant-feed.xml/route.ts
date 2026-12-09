import { connection } from 'next/server'
import { adminDb } from '@/lib/server/telegram'
import { BUSINESS } from '@/lib/business'
import { DEFAULT_GOOGLE_CATEGORY, digitalPrice } from '@/lib/digitalShop'
import { digitalCheckoutReady } from '@/lib/server/digital'
import { SITE_NAME, SITE_URL, truncate } from '@/lib/site'

// Фид товаров AZUKITA Digital для Google Merchant Center (RSS 2.0 с полями g:).
// Адрес для Merchant Center: https://azukita.pro/digital/merchant-feed.xml
// В фид попадают только товары администратора, которые можно оплатить картой прямо сейчас.

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

type Row = {
  id: string
  seller_id: string
  title: string
  category: string
  price: number
  short_description: string | null
  description: string | null
  preview_image_url: string | null
  brand?: string | null
  google_product_category?: string | null
  gallery_urls?: string[] | null
}

export async function GET() {
  await connection()
  let items: Row[] = []
  if (digitalCheckoutReady() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const db = adminDb()
      const { data: admins } = await db.from('profiles').select('id').eq('is_admin', true)
      const adminIds = (admins || []).map((a: { id: string }) => a.id)
      if (adminIds.length) {
        const { data } = await db
          .from('pk_products')
          .select('*')
          .eq('kind', 'konkurs')
          .eq('is_active', true)
          .in('seller_id', adminIds)
          .order('created_at', { ascending: false })
        const rows = (data || []) as Row[]
        const { data: mats } = rows.length
          ? await db.from('pk_product_materials').select('product_id').in('product_id', rows.map((r) => r.id))
          : { data: [] }
        const withFile = new Set((mats || []).map((m: { product_id: string }) => m.product_id))
        items = rows.filter((r) => withFile.has(r.id) && r.preview_image_url && Number(r.price) >= 0.5)
      }
    } catch {
      items = []
    }
  }

  const body = items
    .map((p) => {
      const url = `${SITE_URL}/digital/${p.id}`
      const description = truncate(p.description || p.short_description || p.title, 4900)
      const extra = (p.gallery_urls || []).slice(0, 10).map((u) => `      <g:additional_image_link>${esc(u)}</g:additional_image_link>`).join('\n')
      return `    <item>
      <g:id>${esc(p.id)}</g:id>
      <g:title>${esc(truncate(p.title, 150))}</g:title>
      <g:description>${esc(description)}</g:description>
      <g:link>${esc(url)}</g:link>
      <g:image_link>${esc(p.preview_image_url)}</g:image_link>
${extra ? extra + '\n' : ''}      <g:availability>in_stock</g:availability>
      <g:price>${digitalPrice(p.price).total.toFixed(2)} EUR</g:price>
      <g:condition>new</g:condition>
      <g:brand>${esc(p.brand || SITE_NAME)}</g:brand>
      <g:identifier_exists>no</g:identifier_exists>
      <g:google_product_category>${esc(p.google_product_category || DEFAULT_GOOGLE_CATEGORY)}</g:google_product_category>
      <g:product_type>${esc('AZUKITA Digital > ' + p.category)}</g:product_type>
      <g:shipping>
        <g:country>ES</g:country>
        <g:service>${esc('Цифровая доставка (ссылка на скачивание)')}</g:service>
        <g:price>0.00 EUR</g:price>
      </g:shipping>
    </item>`
    })
    .join('\n')

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${esc('AZUKITA Digital — ' + (BUSINESS.tradeName || SITE_NAME))}</title>
    <link>${esc(SITE_URL + '/digital')}</link>
    <description>${esc('Цифровые товары для ведущих и праздников: программы для Windows, квиз-системы, музыкальные интерактивы.')}</description>
${body}
  </channel>
</rss>
`
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' },
  })
}
