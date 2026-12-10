'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import Script from 'next/script'
import { cleanGaId } from '@/lib/analyticsIds'
import { CONSENT_EVENT, readConsent } from '@/lib/cookieConsent'

export default function GoogleAnalytics() {
  const [gaId, setGaId] = useState<string | null>(null)
  // Аналитика загружается только после согласия на cookie (плашка CookieBanner).
  // Google Consent Mode v2: посетитель согласился только на статистику, рекламные cookie остаются выключены
  const [allowed, setAllowed] = useState(false)

  useEffect(() => {
    const sync = () => setAllowed(readConsent() === 'granted')
    const t = window.setTimeout(sync, 0)
    window.addEventListener(CONSENT_EVENT, sync)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener(CONSENT_EVENT, sync)
    }
  }, [])

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    let isMounted = true

    const fetchSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('site_settings')
          .select('value')
          .eq('key', 'ga_measurement_id')
          .maybeSingle()

        if (!isMounted) return

        if (error) {
          return
        }

        // Только настоящий номер вида G-XXXXXXX: значение вставляется в скрипт
        const cleanId = cleanGaId(data?.value)
        if (cleanId) {
          setGaId(cleanId)
        } else {
          setGaId(null)
        }
      } catch {
        if (isMounted) {
          setGaId(null)
        }
      }
    }

    fetchSettings()

    return () => {
      isMounted = false
    }
  }, [])

  if (!gaId || !allowed) return null

  return (
    <>
      <Script
        strategy="afterInteractive"
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
      />
      <Script
        id="google-analytics"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('consent', 'default', {
              analytics_storage: 'denied',
              ad_storage: 'denied',
              ad_user_data: 'denied',
              ad_personalization: 'denied'
            });
            gtag('consent', 'update', { analytics_storage: 'granted' });
            gtag('js', new Date());
            gtag('config', ${JSON.stringify(gaId)});
          `,
        }}
      />
    </>
  )
}