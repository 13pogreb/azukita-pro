'use client'

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="print:hidden mx-auto block px-6 py-3 rounded-full bg-zinc-900 text-white text-xs uppercase tracking-wider">
      Imprimir / Guardar PDF
    </button>
  )
}
