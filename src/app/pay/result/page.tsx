import { Suspense } from 'react'
export default function PaymentResult(props: { searchParams: Promise<{ cancelled?: string }> }) { return <Suspense fallback={null}><Result {...props} /></Suspense> }
async function Result({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const cancelled = (await searchParams).cancelled === '1'
  return <main className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-6"><div className="max-w-md text-center">
    <h1 className="text-2xl font-bold text-amber-400">AZUKITA PAY</h1>
    <p className="mt-4">{cancelled ? 'Pago cancelado / Оплата отменена' : 'Gracias. Consulta el estado del pago con el prestador del servicio. / Спасибо. Уточните статус платежа у исполнителя.'}</p>
    <a href="/" className="inline-block mt-6 text-amber-400">AZUKITA PRO</a>
  </div></main>
}
