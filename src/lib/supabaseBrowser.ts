import { createBrowserClient as ssrCreateBrowserClient } from '@supabase/ssr'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BrowserClient = ReturnType<typeof ssrCreateBrowserClient<any>>

function createMockSupabase(): BrowserClient {
  const emptyResult = { data: null, error: null, count: 0 }
  const queryProxy: unknown = new Proxy(() => queryProxy, {
    get(_target, prop) {
      if (prop === 'then') {
        return (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
          Promise.resolve(emptyResult).then(onFulfilled, onRejected)
      }
      if (prop === 'catch') {
        return (onRejected?: (e: unknown) => unknown) => Promise.resolve(emptyResult).catch(onRejected)
      }
      if (prop === 'finally') {
        return (onFinally?: () => void) => Promise.resolve(emptyResult).finally(onFinally)
      }
      return () => queryProxy
    },
    apply() {
      return queryProxy
    },
  })

  const authStub = {
    getUser: async () => ({ data: { user: null }, error: null }),
    getSession: async () => ({ data: { session: null }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    signOut: async () => ({ error: null }),
    signInWithPassword: async () => ({
      data: { user: null, session: null },
      error: new Error('Supabase не настроен'),
    }),
    signUp: async () => ({
      data: { user: null, session: null },
      error: new Error('Supabase не настроен'),
    }),
    resetPasswordForEmail: async () => ({
      data: null,
      error: new Error('Supabase не настроен'),
    }),
    updateUser: async () => ({
      data: { user: null },
      error: new Error('Supabase не настроен'),
    }),
  }

  const channelStub = {
    on() {
      return channelStub
    },
    subscribe() {
      return channelStub
    },
  }

  const storageStub = {
    from: () => ({
      upload: async () => ({ data: null, error: new Error('Supabase не настроен') }),
      getPublicUrl: () => ({ data: { publicUrl: '' } }),
    }),
  }

  return {
    from: () => queryProxy,
    rpc: () => queryProxy,
    auth: authStub,
    channel: () => channelStub,
    removeChannel: () => {},
    storage: storageStub,
  } as unknown as BrowserClient
}

let cachedMock: BrowserClient | null = null

export function createBrowserClient(supabaseUrl?: string, supabaseKey?: string): BrowserClient {
  const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL || ''
  const key = supabaseKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  if (!url || !key) {
    if (!cachedMock) cachedMock = createMockSupabase()
    return cachedMock
  }
  return ssrCreateBrowserClient(url, key)
}
