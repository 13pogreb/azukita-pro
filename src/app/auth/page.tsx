'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { CATEGORY_GROUPS, SPECIALIST_CATEGORIES, joinCategories } from '@/lib/categories'
import PasswordInput from '@/components/PasswordInput'
import { readRefCookie } from '@/lib/referrals'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
const supabase =
  supabaseUrl && supabaseKey ? createBrowserClient(supabaseUrl, supabaseKey) : null

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true)
  const [isForgotPassword, setIsForgotPassword] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'client' | 'specialist' | 'marketer' | null>(null)
  const [inviteCode, setInviteCode] = useState('')
  const [categories, setCategories] = useState<string[]>([])
  const [categoryQuery, setCategoryQuery] = useState('')
  const [rulesAccepted, setRulesAccepted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  // Пришёл по личной ссылке специалиста: сразу открываем регистрацию клиента
  const [invited, setInvited] = useState(false)

  useEffect(() => {
    void Promise.resolve().then(() => {
      const q = new URLSearchParams(window.location.search)
      if (q.get('mode') === 'signup') setIsLogin(false)
      if (q.get('role') === 'client') setRole('client')
      setInvited(Boolean(readRefCookie()))
    })
  }, [])

  const handleAuth = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setMessage('')

    try {
      if (!supabase) throw new Error('Supabase не подключен')

      if (isForgotPassword) {
        if (!email.trim()) throw new Error('Введите ваш Email')

        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/update-password`,
        })

        if (error) throw error

        setMessage('Инструкция по восстановлению отправлена на ваш Email!')
        setLoading(false)
        return
      }

      if (password.length < 6) {
        throw new Error('Пароль должен содержать минимум 6 символов')
      }

      if (!isLogin) {
        // Роль выбирают явно: раньше по умолчанию стоял «Клиент», и специалисты
        // регистрировались клиентами, не заметив переключатель.
        if (!role) {
          throw new Error('Выберите, кто вы: клиент, специалист или реклама и продвижение')
        }

        if (!rulesAccepted) {
          throw new Error('Подтвердите, что ознакомились с правилами сервиса')
        }

        if (role === 'specialist') {
          if (!categories.length) throw new Error('Выберите хотя бы одну категорию специалиста')
          if (!inviteCode.trim()) {
            throw new Error('Введите инвайт-код для специалиста')
          }

          const { data: isValidCode, error: rpcError } = await supabase.rpc(
            'verify_specialist_invite',
            { code_input: inviteCode.trim() }
          )

          if (rpcError || !isValidCode) {
            throw new Error('Неверный инвайт-код для специалиста')
          }
        }

        // Роль и инвайт-код проверяет сама база при создании аккаунта
        // (триггер check_signup_invite), профиль тоже создаёт база.
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              role,
              ...(role === 'specialist' ? { category: joinCategories(categories) } : {}),
              invite_code: role === 'specialist' ? inviteCode.trim() : '',
              // Пришёл по ссылке специалиста — станет его «своим клиентом» (без комиссии)
              ...(role === 'client' && readRefCookie() ? { ref: readRefCookie() } : {}),
              rules_accepted_at: new Date().toISOString(),
            },
          },
        })

        if (authError) {
          if (role === 'specialist' && /database error/i.test(authError.message)) {
            throw new Error('Неверный инвайт-код для специалиста')
          }
          throw authError
        }

        if (authData.user) {
          setInviteCode('')
          setCategories([])
          setCategoryQuery('')
          setMessage(
            role === 'specialist' || role === 'marketer'
              ? 'Регистрация успешна! Войдите и заполните анкету в личном кабинете. После сохранения она уйдёт на проверку администратору.'
              : 'Регистрация успешна! Теперь вы можете войти.'
          )
          setIsLogin(true)
        }
        return
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (signInError) throw signInError

      setMessage('Успешный вход! Перенаправление...')
      // Возвращаем на страницу, с которой пришли (например, профиль специалиста).
      const next = new URLSearchParams(window.location.search).get('next') || ''
      window.location.href = next.startsWith('/') && !next.startsWith('//') ? next : '/'
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Неизвестная ошибка'
      setMessage('Ошибка: ' + errorMessage)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">
            {isForgotPassword
              ? 'Восстановление пароля'
              : isLogin
              ? 'Вход в AZUKITA'
              : 'Регистрация в AZUKITA'}
          </h1>
          <p className="text-sm text-slate-400">Маркетплейс event-индустрии</p>
        </div>

        {message && (
          <div
            className={`p-3 rounded-lg text-center text-sm ${
              message.includes('Ошибка')
                ? 'bg-red-900/50 text-red-200'
                : 'bg-green-900/50 text-green-200'
            }`}
          >
            {message}
          </div>
        )}

        <form onSubmit={handleAuth} className="space-y-4">
          {!isLogin && !isForgotPassword && (
            <div className="space-y-2">
            <p className="text-sm text-slate-300 text-center">Кто вы?</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setRole('client')}
                className={`py-2 px-1 rounded-xl text-sm leading-tight border transition ${
                  role === 'client'
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                Клиент
              </button>
              <button
                type="button"
                onClick={() => setRole('specialist')}
                className={`py-2 px-1 rounded-xl text-sm leading-tight border transition ${
                  role === 'specialist'
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                Специалист
              </button>
              <button
                type="button"
                onClick={() => setRole('marketer')}
                className={`py-2 px-1 rounded-xl text-sm leading-tight border transition ${
                  role === 'marketer'
                    ? 'bg-rose-600 border-rose-500 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                Реклама и продвижение
              </button>
            </div>
            <p className="text-xs text-slate-500 text-center">
              {role === 'specialist'
                ? 'Вы предлагаете услуги на сайте. Нужен инвайт-код от администратора.'
                : role === 'client'
                ? 'Вы ищете и заказываете услуги специалистов.'
                : role === 'marketer'
                ? 'Вы блогер, таргетолог, SMM или агентство и продвигаете бизнес. Вас увидят специалисты и рестораны, клиентам анкета не показывается.'
                : 'Специалистам нужен инвайт-код от администратора.'}
            </p>
            </div>
          )}

          {!isLogin && !isForgotPassword && role === 'client' && invited && (
            <p className="text-xs text-emerald-300 text-center bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
              Вы пришли по приглашению специалиста. После регистрации войдите, и вы вернётесь на его страницу, чтобы
              отправить заявку.
            </p>
          )}

          {!isLogin && !isForgotPassword && role === 'specialist' && (
            <section className="space-y-3 rounded-xl border border-slate-700 p-3">
              <div><h2 className="text-sm font-semibold text-amber-200">Чем вы занимаетесь?</h2><p className="text-xs text-slate-400 mt-1">Выберите одно или несколько направлений. Они появятся в вашей анкете.</p></div>
              <input type="search" aria-label="Поиск категории" placeholder="Поиск категории..." value={categoryQuery} onChange={e => setCategoryQuery(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"/>
              {categories.length > 0 && <div className="flex flex-wrap gap-1.5">{categories.map(c => <button key={c} type="button" onClick={() => setCategories(prev => prev.filter(v => v !== c))} className="rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-xs text-amber-200" aria-label={'Удалить ' + c}>{c} ×</button>)}</div>}
              <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
                {CATEGORY_GROUPS.map(g => {
                  const matches = g.values.filter(v => (v + ' ' + (SPECIALIST_CATEGORIES.find(c => c.value === v)?.label || '')).toLowerCase().includes(categoryQuery.trim().toLowerCase()))
                  return matches.length > 0 && <div key={g.label} className="space-y-1.5"><h3 className="text-xs font-medium text-slate-400">{g.label}</h3><div className="flex flex-wrap gap-1.5">{matches.map(c => <button key={c} type="button" aria-pressed={categories.includes(c)} onClick={() => setCategories(prev => prev.includes(c) ? prev.filter(v => v !== c) : [...prev,c])} className={`rounded-lg border px-2.5 py-2 text-xs transition ${categories.includes(c) ? 'bg-amber-500 border-amber-500 text-slate-950 font-medium' : 'border-slate-700 bg-slate-800 text-slate-200'}`}>{categories.includes(c) ? '✓ ' : ''}{c}</button>)}</div></div>
                })}
                {!SPECIALIST_CATEGORIES.some(c => (c.value + ' ' + c.label).toLowerCase().includes(categoryQuery.trim().toLowerCase())) && <p className="text-xs text-slate-400">Ничего не найдено. Попробуйте другое название.</p>}
              </div>
              <p className="text-xs text-slate-400">Выбрано: {categories.length}</p>
            </section>
          )}

          {!isLogin && !isForgotPassword && role === 'specialist' && (
            <input
              type="text"
              placeholder="Введите инвайт-код специалиста"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-rose-500"
            />
          )}

          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-rose-500"
          />

          {!isForgotPassword && (
            <>
              <PasswordInput
                required
                minLength={6}
                placeholder="Пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-rose-500"
              />

              <div className="text-right">
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(true)
                    setMessage('')
                  }}
                  className="py-2 -my-2 text-xs text-rose-400 hover:text-rose-300 transition"
                >
                  Забыли пароль?
                </button>
              </div>
            </>
          )}

          {!isLogin && !isForgotPassword && (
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
          )}

          <button
            type="submit"
            disabled={loading || (!isLogin && !isForgotPassword && !rulesAccepted)}
            className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-sm font-medium transition disabled:opacity-50"
          >
            {loading
              ? 'Загрузка...'
              : isForgotPassword
              ? 'Отправить ссылку'
              : isLogin
              ? 'Войти'
              : 'Зарегистрироваться'}
          </button>
        </form>

        <div className="text-center space-y-2">
          {isForgotPassword ? (
            <button
              type="button"
              onClick={() => {
                setIsForgotPassword(false)
                setMessage('')
              }}
              className="py-3 -my-1 text-sm text-slate-400 hover:text-slate-200 transition"
            >
              ← Вернуться к входу
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setIsLogin(!isLogin)
                setMessage('')
              }}
              className="py-3 -my-1 text-sm text-slate-400 hover:text-slate-200 transition"
            >
              {isLogin ? 'Нет аккаунта? Зарегистрироваться' : 'Уже есть аккаунт? Войти'}
            </button>
          )}
        </div>
      </div>
    </main>
  )
}