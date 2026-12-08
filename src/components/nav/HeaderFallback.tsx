// Шапка-заглушка той же высоты, пока не загрузилась настоящая (чтобы страница не прыгала)
export function HeaderFallback() {
  return (
    <div className="sticky top-0 pt-[env(safe-area-inset-top)] z-40 bg-[#0a0a0a]/90 border-b border-zinc-800/80">
      <div className="max-w-7xl mx-auto px-4 md:px-8 h-14 md:h-16 flex items-center">
        <span className="text-lg md:text-xl font-light tracking-wide text-amber-100">
          AZUKITA <span className="text-amber-400">PRO</span>
        </span>
      </div>
    </div>
  )
}
