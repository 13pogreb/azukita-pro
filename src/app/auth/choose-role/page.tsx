'use client'

// Первый вход через Google: человек выбирает, кто он. Без этого специалист остался бы
// клиентом и не попал бы в каталог. Проверку инвайт-кода делает база (complete_oauth_signup).
import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { joinCategories } from '@/lib/categories'
import { needsRoleChoice, safeNext } from '@/lib/googleAuth'
import { readRefCookie } from '@/lib/referrals'
import CategoryPicker from '@/components/CategoryPicker'
import RolePicker, { type SignupRole } from '@/components/RolePicker'

const ERRORS: Record<string, string> = {
  INVALID_SPECIALIST_INVITE: 'Неверный инвайт-код для специалиста',
  NO_CATEGORIES: 'Выберите хотя бы одну категорию специалиста',
  INVALID_ROLE: 'Выберите, кто вы',
}

export default function ChooseRolePage() {
  const [ready, setReady] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<SignupRole | null>(null)
  const [categories, setCategories] = useState<string[]>([])
  const [inviteCode, setInviteCode] = useState('')
  const [rulesAccepted, setRulesAccepted] = useState(false)
  const [invited, setInvited] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    const check = async () => {
      const supabase = createBrowserClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        window.location.replace('/auth')
        return
      }
      const next = safeNext(new URLSearchParams(window.location.search).get('next'))
      if (!(await needsRoleChoice(supabase, user.id))) {
        window.location.replace(next || '/dashboard')
        return
      }
      const ref = readRefCookie()
      setInvited(Boolean(ref))
      if (ref) setRole('client')
      setEmail(user.email || '')
      setReady(true)
    }
    void check()
  }, [])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setMessage('')
    if (!role) return setMessage('Ошибка: Выберите, кто вы: клиент, специалист или реклама и продвижение')
    if (role === 'specialist') {
      if (!categories.length) return setMessage('Ошибка: Выберите хотя бы одну категорию специалиста')
      if (!inviteCode.trim()) return setMessage('Ошибка: Введите инвайт-код для специалиста')
    }
    if (!rulesAccepted) return setMessage('Ошибка: Подтвердите, что ознакомились с правилами сервиса')

    setLoading(true)
    const supabase = createBrowserClient()
    const { error } = await supabase.rpc('complete_oauth_signup', {
      p_role: role,
      p_invite_code: role === 'specialist' ? inviteCode.trim() : '',
      p_categories: role === 'specialist' ? joinCategories(categories) : '',
      p_ref: role === 'client' ? readRefCookie() || '' : '',
    })
    if (error) {
      setLoading(false)
      const key = Object.keys(ERRORS).find((k) => error.message.includes(k))
      if (error.message.includes('ROLE_ALREADY_CHOSEN')) {
        window.location.replace('/dashboard')
        return
      }
      setMessage('Ошибка: ' + (key ? ERRORS[key] : error.message))
      return
    }

    const next = safeNext(new URLSearchParams(window.location.search).get('next'))
    // Специалисту и рекламщику сразу открываем кабинет, чтобы заполнить анкету
    window.location.replace(role === 'client' ? next || '/' : '/dashboard')
  }

  if (!ready) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <p className="text-sm text-slate-300">Загрузка...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Последний шаг</h1>
          <p className="text-sm text-slate-400">
            Вы вошли через Google{email ? ` как ${email}` : ''}. Расскажите, кто вы.
          </p>
        </div>

        {message && (
          <div className="p-3 rounded-lg text-center text-sm bg-red-900/50 text-red-200">{message}</div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <RolePicker role={role} setRole={setRole} />

          {role === 'client' && invited && (
            <p className="text-xs text-emerald-300 text-center bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
              Вы пришли по приглашению специалиста и станете его клиентом.
            </p>
          )}

          {role === 'specialist' && (
            <>
              <CategoryPicker categories={categories} setCategories={setCategories} />
              <input
                type="text"
                placeholder="Введите инвайт-код специалиста"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-rose-500"
              />
            </>
          )}

          <label className="flex items-start gap-3 text-sm text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              required
              checked={rulesAccepted}
              onChange={(e) => setRulesAccepted(e.target.checked)}
              className="mt-0.5 w-5 h-5 shrink-0 accent-rose-600"
            />
            <span>
              Я ознакомился(-ась) с{' '}
              <a href={role === 'client' || !role ? '/rules' : '/rules?tab=specialists'} target="_blank" rel="noopener noreferrer" className="text-rose-400 underline hover:text-rose-300">
                правилами сервиса
              </a>{' '}
              и подтверждаю согласие на их выполнение
            </span>
          </label>

          <button
            type="submit"
            disabled={loading || !rulesAccepted}
            className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-sm font-medium transition disabled:opacity-50"
          >
            {loading ? 'Сохраняем...' : 'Готово'}
          </button>
        </form>
      </div>
    </main>
  )
}
