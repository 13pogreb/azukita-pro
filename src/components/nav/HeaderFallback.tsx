// Шапка-заглушка той же высоты, пока не загрузилась настоящая (чтобы страница не прыгала)
export function HeaderFallback() {
  return (
    <div className="az-top">
      <div>
        <span className="az-logo">
          AZUKITA <span>PRO</span>
        </span>
      </div>
    </div>
  )
}
