'use client'

// Кто сейчас вошёл на сайт: нужен шапке, меню кабинета и хлебным крошкам.
// Профиль грузится один раз на вкладку и обновляется при входе или выходе.
import { useSyncExternalStore } from 'react'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { fetchMembership, type Membership } from './membership'

export type CurrentUser = {
  id: string
  role: string | null
  full_name: string | null
  avatar_url: string | null
  is_admin: boolean
  // Топ / PRO (null — нет статуса или SQL ещё не запущен)
  membership: Membership | null
}

type State = { loading: boolean; user: CurrentUser | null }

let supabaseClient: ReturnType<typeof createBrowserClient> | null = null
export function getSupabase() {
  if (!supabaseClient) {
    supabaseClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  }
  return supabaseClient
}

let state: State = { loading: true, user: null }
let pending: Promise<void> | null = null
let subscribed = false
const listeners = new Set<() => void>()

function emit(next: State) {
  state = next
  listeners.forEach((l) => l())
}

async function load() {
  const supabase = getSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    emit({ loading: false, user: null })
    return
  }
  const { data } = await supabase
    .from('profiles')
    .select('id, role, full_name, avatar_url, is_admin')
    .eq('id', user.id)
    .maybeSingle()
  const membership = data?.role === 'specialist' ? await fetchMembership(supabase, user.id) : null
  emit({
    loading: false,
    user: {
      id: user.id,
      role: data?.role ?? null,
      full_name: data?.full_name ?? null,
      avatar_url: data?.avatar_url ?? null,
      is_admin: Boolean(data?.is_admin),
      membership,
    },
  })
}

function ensureLoaded() {
  if (!pending) pending = load().catch(() => emit({ loading: false, user: null }))
  if (!subscribed) {
    subscribed = true
    getSupabase().auth.onAuthStateChange((event: string) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        pending = load().catch(() => emit({ loading: false, user: null }))
      }
    })
  }
}

const SERVER_STATE: State = { loading: true, user: null }

function subscribe(listener: () => void) {
  listeners.add(listener)
  ensureLoaded()
  return () => {
    listeners.delete(listener)
  }
}

export function useCurrentUser(): State {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE)
}

export async function logout() {
  await getSupabase().auth.signOut()
  window.location.href = '/'
}
