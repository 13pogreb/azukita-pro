'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'

const STORAGE = 'azukita_restaurant_claim'
const ERRORS: Record<string,string> = {
  invalid: 'Ссылка недействительна или истекла. Откройте приглашение снова в Telegram.',
  separate_account_required: 'Зарегистрируйте для ресторана отдельный аккаунт',
  account_not_eligible: 'Роль ресторана доступна только активному аккаунту клиента. Войдите в подходящий аккаунт.',
  onboarding_required: 'Завершите регистрацию и выберите роль клиента.',
  telegram_conflict: 'Telegram уже связан с другим аккаунтом или этот аккаунт связан с другим Telegram. Обратитесь к администратору.',
  unauthorized: 'Сначала войдите в свой аккаунт.',
}
export default function RestaurantJoinPage() {
  const [claim, setClaim] = useState('')
  const [email, setEmail] = useState('')
  const [accountError, setAccountError] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const run = async () => {
      const fragment = window.location.hash.slice(1)
      if (/^[A-Za-z0-9_-]{32}$/.test(fragment)) {
        sessionStorage.setItem(STORAGE, fragment)
        window.history.replaceState(null, '', window.location.pathname)
      }
      setClaim(sessionStorage.getItem(STORAGE) || '')
      const db = createBrowserClient()
      const { data: { user } } = await db.auth.getUser()
      setEmail(user?.email || '')
      if (user) {
        const { data: profile } = await db.from('profiles').select('role, is_admin, is_active').eq('id', user.id).maybeSingle()
        if (profile && (profile.role !== 'client' || profile.is_admin === true)) {
          setAccountError(profile.role === 'restaurant' && profile.is_admin !== true
            ? 'Этот аккаунт уже имеет роль ресторана. Зарегистрируйте для ресторана отдельный аккаунт.'
            : ERRORS.separate_account_required)
        } else if (profile && profile.is_active !== true) {
          setAccountError(ERRORS.account_not_eligible)
        }
      }
      setReady(true)
    }
    void run()
  }, [])
  const redeem = async () => {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/restaurant-invites/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ claim }) })
      const result = await res.json()
      if (!res.ok) throw new Error(ERRORS[result.error] || 'Не удалось подключить ресторан. Попробуйте позже.')
      sessionStorage.removeItem(STORAGE)
      setDone(true)
    } catch (e) { setError(e instanceof Error ? e.message : 'Ошибка') }
    finally { setBusy(false) }
  }
  return <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-6">
    <section className="w-full max-w-md rounded-3xl border border-zinc-800 p-6 space-y-4">
      <h1 className="text-2xl font-semibold">Подключение ресторана</h1>
      {!ready ? <p>Проверяем приглашение…</p> : done ? <>
        <p className="text-emerald-300">Роль ресторана назначена, Telegram подключён.</p>
        <Link className="block rounded-xl bg-amber-400 text-zinc-950 p-3 text-center" href="/dashboard">Открыть кабинет</Link>
      </> : !claim ? <p className="text-zinc-400">Откройте приватную ссылку, которую отправил бот после приглашения.</p> : !email ? <>
        <p className="text-sm text-zinc-300">Войдите в аккаунт или зарегистрируйтесь как клиент. После подтверждения он получит роль ресторана.</p>
        <Link className="block rounded-xl bg-amber-400 text-zinc-950 p-3 text-center" href="/auth?next=%2Frestaurant%2Fjoin">Войти</Link>
        <Link className="block text-center text-amber-300" href="/auth?mode=signup&role=client&next=%2Frestaurant%2Fjoin">Зарегистрироваться</Link>
      </> : accountError ? <>
        <p role="alert" className="text-red-300">{accountError}</p>
        <p className="text-sm text-zinc-400">Выйдите из текущего аккаунта, затем зарегистрируйтесь как клиент или войдите в отдельный аккаунт ресторана.</p>
        <Link href="/dashboard" className="text-sm text-amber-300">Перейти в кабинет</Link>
      </> : <>
        <p className="text-zinc-300">Подключить Telegram к аккаунту <strong>{email}</strong> и назначить ему роль ресторана?</p>
        <button disabled={busy} onClick={() => void redeem()} className="w-full rounded-xl bg-amber-400 text-zinc-950 p-3 disabled:opacity-50">{busy ? 'Подключение…' : 'Подтвердить'}</button>
        <p className="text-xs text-zinc-500">Если это не нужный аккаунт, выйдите из него перед подтверждением.</p>
        <Link href="/dashboard" className="text-sm text-amber-300">Перейти в кабинет</Link>
      </>}
      {error && <p role="alert" className="text-red-300 text-sm">{error}</p>}
    </section>
  </main>
}
