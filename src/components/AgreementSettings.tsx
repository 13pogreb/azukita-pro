'use client'

// Кабинет специалиста → «Соглашение с клиентом»: включить по желанию и написать свой текст.
import { useEffect, useState } from 'react'
import { getSupabase, useCurrentUser } from '@/lib/useCurrentUser'
import { DEFAULT_AGREEMENT, type AgreementTemplate } from '@/lib/agreements'
import Icon from '@/components/ui/Icon'

export default function AgreementSettings({ specialistId }: { specialistId: string }) {
  const [ready, setReady] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [body, setBody] = useState(DEFAULT_AGREEMENT)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  // Таблицы соглашений нет в базе (не запущен sql/3-agreements.sql)
  const [missing, setMissing] = useState(false)
  const { user } = useCurrentUser()

  useEffect(() => {
    const load = async () => {
      const { data, error: e } = await getSupabase()
        .from('agreement_templates')
        .select('specialist_id, enabled, body')
        .eq('specialist_id', specialistId)
        .maybeSingle()
      if (e) {
        setMissing(true) // SQL ещё не запущен — показываем подсказку вместо настроек
        return
      }
      const t = data as AgreementTemplate | null
      if (t) {
        setEnabled(t.enabled)
        if (t.body.trim()) setBody(t.body)
      }
      setReady(true)
    }
    void load()
  }, [specialistId])

  // Техническую подсказку видит только администратор, специалисту блок просто не показываем
  if (missing && !user?.is_admin) return null
  if (missing) {
    return (
      <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 space-y-2">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium"><Icon name="pen" className="az-ii" /> Соглашение с клиентом</h2>
        <p className="text-sm text-zinc-400">
          Видно только администратору: соглашения не подключены в базе. Запустите sql/3-agreements.sql в Supabase, и
          здесь появится настройка.
        </p>
      </section>
    )
  }
  if (!ready) return null

  const save = async (nextEnabled = enabled) => {
    setSaving(true)
    setSaved(false)
    setError('')
    const { error: e } = await getSupabase()
      .from('agreement_templates')
      .upsert({ specialist_id: specialistId, enabled: nextEnabled, body, updated_at: new Date().toISOString() })
    setSaving(false)
    if (e) {
      setError('Не получилось сохранить. Попробуйте ещё раз.')
      return
    }
    setEnabled(nextEnabled)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 space-y-5">
      <div className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium"><Icon name="pen" className="az-ii" /> Соглашение с клиентом</h2>
        <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enabled}
            disabled={saving}
            onChange={(e) => save(e.target.checked)}
            className="accent-amber-500 w-4 h-4"
          />
          Пользоваться
        </label>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        По желанию. Если включите, в принятой заявке появится кнопка «Отправить соглашение». Сайт добавит к вашему
        тексту дату, город и цену из заявки. Клиент прочитает и подпишет прямо на сайте, а соглашение сохранится в
        заявке, его можно распечатать или сохранить в PDF.
      </p>

      {enabled && (
        <div className="space-y-3">
          <label className="block text-xs text-zinc-400 space-y-1">
            <span>Ваш текст соглашения (можно поправить образец под себя)</span>
            <textarea
              rows={12}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl px-4 py-3 text-sm text-zinc-200 leading-relaxed focus:border-amber-500 outline-none"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => save()}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-zinc-950 text-xs font-bold uppercase tracking-wider hover:bg-amber-400 transition disabled:opacity-50"
            >
              {saving ? 'Сохранение...' : 'Сохранить текст'}
            </button>
            <button
              type="button"
              onClick={() => setBody(DEFAULT_AGREEMENT)}
              className="px-4 py-2.5 rounded-xl text-zinc-500 text-xs uppercase tracking-wider hover:text-zinc-300"
            >
              Вернуть образец
            </button>
            {saved && <span className="text-xs text-emerald-400">Сохранено <Icon name="check" className="az-ii" /></span>}
          </div>
          <p className="text-[11px] text-zinc-500">
            Это простая электронная подпись: сайт хранит, кто и когда подписал. Для крупных заказов текст лучше
            показать юристу.
          </p>
        </div>
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </section>
  )
}
