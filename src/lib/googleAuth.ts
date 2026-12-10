// Вход и регистрация через Google. Правила в базе: supabase/google-signin.sql
import type { createBrowserClient } from '@/lib/supabaseBrowser'

type Client = ReturnType<typeof createBrowserClient>

// Безопасный адрес возврата: только страницы нашего сайта
export function safeNext(next: string | null | undefined): string {
  const v = next || ''
  return v.startsWith('/') && !v.startsWith('//') ? v : ''
}

// Нужно ли этому пользователю ещё выбрать роль (первый вход через Google).
// Если SQL ещё не запущен, таблицы нет — считаем, что не нужно.
export async function needsRoleChoice(supabase: Client, userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('oauth_onboarding')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  return !error && Boolean(data)
}

export async function signInWithGoogle(supabase: Client, next: string) {
  const callback = new URL('/auth/callback', window.location.origin)
  const n = safeNext(next)
  if (n) callback.searchParams.set('next', n)
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: callback.toString(),
      queryParams: { prompt: 'select_account' },
    },
  })
}
