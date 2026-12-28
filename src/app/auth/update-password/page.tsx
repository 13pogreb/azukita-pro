'use client'

import { toast } from '@/components/ui/Toaster'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useState } from 'react'
import PasswordInput from '@/components/PasswordInput'

export default function UpdatePasswordPage() {
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    const { error } = await supabase.auth.updateUser({ password })

    if (error) {
      toast('Ошибка при обновлении пароля: ' + error.message, true)
    } else {
      toast('Пароль успешно изменен!')
      window.location.href = '/dashboard'
    }
    setLoading(false)
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-6">
        <h1 className="text-xl font-light text-amber-100">Новый пароль</h1>
        <p className="text-xs text-zinc-500">Введите новый пароль для вашей учетной записи.</p>
        
        <form onSubmit={handleUpdatePassword} className="space-y-4">
          <PasswordInput
            placeholder="Новый пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500"
            required
          />
          <button 
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold uppercase tracking-widest text-xs rounded-xl transition"
          >
            {loading ? 'Сохранение...' : 'Обновить пароль'}
          </button>
        </form>
      </div>
    </main>
  )
}