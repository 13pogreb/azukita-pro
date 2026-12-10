'use client'

// Сюда Google возвращает человека после входа. Supabase сам меняет код из адреса на сессию.
// Новичка отправляем выбрать роль, остальных — туда, откуда пришли.
import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { needsRoleChoice, safeNext } from '@/lib/googleAuth'

export default function AuthCallbackPage() {
  const [error, setError] = useState('')

  useEffect(() => {
    const run = async () => {
      const q = new URLSearchParams(window.location.search)
      const next = safeNext(q.get('next'))
      const oauthError = q.get('error_description') || q.get('error')
      if (oauthError) {
        setError(oauthError)
        return
      }

      const supabase = createBrowserClient()
      let {
        data: { session },
      } = await supabase.auth.getSession()

      // Если автоматический обмен кода не сработал, пробуем вручную
      const code = q.get('code')
      if (!session && code) {
        const res = await supabase.auth.exchangeCodeForSession(code)
        session = res.data.session
        if (res.error) {
          setError(res.error.message)
          return
        }
      }

      if (!session) {
        setError('Не удалось войти. Попробуйте ещё раз.')
        return
      }

      if (await needsRoleChoice(supabase, session.user.id)) {
        window.location.replace('/auth/choose-role' + (next ? '?next=' + encodeURIComponent(next) : ''))
        return
      }
      window.location.replace(next || '/')
    }
    void run()
  }, [])

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl space-y-4 text-center">
        {error ? (
          <>
            <h1 className="text-xl font-bold">Вход не получился</h1>
            <p className="text-sm text-red-200 bg-red-900/50 rounded-lg p-3">{error}</p>
            <a href="/auth" className="inline-block py-3 px-6 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-sm font-medium transition">
              Вернуться ко входу
            </a>
          </>
        ) : (
          <p className="text-sm text-slate-300">Входим в AZUKITA...</p>
        )}
      </div>
    </main>
  )
}
