'use client'

export type SignupRole = 'client' | 'specialist' | 'marketer'

const ROLES: { value: SignupRole; label: string }[] = [
  { value: 'client', label: 'Клиент' },
  { value: 'specialist', label: 'Специалист' },
  { value: 'marketer', label: 'Реклама и продвижение' },
]

// «Кто вы?» при регистрации: роль выбирают явно, без значения по умолчанию
export default function RolePicker({
  role,
  setRole,
}: {
  role: SignupRole | null
  setRole: (role: SignupRole) => void
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-slate-300 text-center">Кто вы?</p>
      <div className="grid grid-cols-3 gap-2">
        {ROLES.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => setRole(r.value)}
            className={`py-2 px-1 rounded-xl text-sm leading-tight border transition ${
              role === r.value
                ? 'bg-rose-600 border-rose-500 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-300'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500 text-center">
        {role === 'specialist'
          ? 'Вы предлагаете услуги на сайте. Анкету проверит администратор, после этого она появится в каталоге.'
          : role === 'client'
          ? 'Вы ищете и заказываете услуги специалистов.'
          : role === 'marketer'
          ? 'Вы блогер, таргетолог, SMM или агентство и продвигаете бизнес. Вас увидят специалисты и рестораны, клиентам анкета не показывается.'
          : 'Выберите один вариант.'}
      </p>
    </div>
  )
}
