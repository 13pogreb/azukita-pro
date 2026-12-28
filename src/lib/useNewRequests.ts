'use client'

// Сколько заявок ждут ответа: у специалиста новые, у клиента те, где специалист предложил другие условия.
// Только чтение, для красного кружка в шапке.
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { getSupabase, type CurrentUser } from './useCurrentUser'

export function useNewRequests(user: CurrentUser | null): number {
  const pathname = usePathname()
  const [count, setCount] = useState(0)
  const id = user?.id
  const role = user?.role

  useEffect(() => {
    if (!id || (role !== 'specialist' && role !== 'client')) return
    let cancelled = false
    const base = getSupabase().from('requests').select('id', { count: 'exact', head: true })
    const query =
      role === 'specialist'
        ? base.eq('specialist_id', id).or('status.eq.new,status.is.null')
        : base.eq('client_id', id).eq('status', 'review')
    query.then(({ count: n, error }) => {
      if (!cancelled && !error) setCount(n || 0)
    })
    return () => {
      cancelled = true
    }
  }, [id, role, pathname])

  return id ? count : 0
}
