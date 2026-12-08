import { Suspense } from 'react'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { ownerAllowed, configured } from '@/lib/server/owner-pay'
import OwnerPay from './OwnerPay'

export default function Page() { return <Suspense fallback={null}><PrivatePay /></Suspense> }
async function PrivatePay() {
  await connection()
  if (!await ownerAllowed()) notFound()
  return <main className="min-h-screen bg-zinc-950 text-white px-4 py-10"><div className="max-w-2xl mx-auto">
    <a href="/admin" className="text-zinc-400 text-sm">← Админ-панель</a>
    <h1 className="text-3xl font-bold mt-5 text-amber-400">AZUKITA PAY</h1>
    <p className="text-zinc-400 mt-2 mb-6">Личные платежи • без комиссии AZUKITA</p>
    {configured() ? <OwnerPay /> : <p>Раздел ещё не активирован.</p>}
  </div></main>
}
