'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import Script from 'next/script'
import { cleanGaId } from '@/lib/analyticsIds'

export default function GoogleAnalytics() {
  const [gaId, setGaId] = useState<string | null>(null)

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

  if (!gaId) return null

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
            gtag('js', new Date());
            gtag('config', ${JSON.stringify(gaId)});
          `,
        }}
      />
    </>
  )
}