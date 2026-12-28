'use client'

import { toast } from '@/components/ui/Toaster'
import { PROFILE_PUBLIC_COLUMNS } from '@/lib/profileColumns'
import Link from 'next/link'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { useEffect, useState } from 'react'
import { uploadImage } from '@/lib/uploadImage'
import { cleanAdsId, cleanGaId } from '@/lib/analyticsIds'
import ModerationQueue from '@/components/ModerationQueue'
import AdminTenders from '@/components/AdminTenders'
import AdminProfileEditor from '@/components/AdminProfileEditor'
import { fetchMemberships, isPro as isProMember, isTop as isTopMember, type MembershipMap } from '@/lib/membership'
import Icon from '@/components/ui/Icon'

interface AdminProfile {
  id: string
  full_name: string | null
  category: string | null
  price: string | null
  avatar_url: string | null
  is_active: boolean | null
  is_verified: boolean | null
  is_top: boolean | null
  role?: string | null
  moderation_status?: string | null
  created_at?: string
}

interface AdminRequest {
  id: string
  specialist_id: string
  client_id: string | null
  status?: string | null
  client_name: string
  client_phone: string
  event_date: string
  message: string | null
  created_at: string
}

interface AdminMessage {
  id: string
  request_id: string
  sender_id: string
  body: string
  created_at: string
}

interface AdminPromo {
  id: string
  title: string
  subtitle: string | null
  image_url: string
  link_url: string | null
  is_active: boolean
  sort_order: number
}

const MODERATION_BADGE: Record<string, { label: string; cls: string }> = {
  approved: { label: 'Одобрена', cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' },
  pending: { label: 'На проверке', cls: 'bg-red-500/10 text-red-300 border-red-500/30' },
  rejected: { label: 'Отклонена', cls: 'bg-red-500/10 text-red-400 border-red-500/30' },
  draft: { label: 'Не заполнена', cls: 'bg-zinc-800 text-zinc-500 border-zinc-700' },
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return String(error)
}

export default function AdminPage() {
  const [profiles, setProfiles] = useState<AdminProfile[]>([])
  // Статусы Топ и PRO (меняются на странице /admin/club)
  const [memberships, setMemberships] = useState<MembershipMap>({})
  const [marketerPending, setMarketerPending] = useState(0)
  const [requests, setRequests] = useState<AdminRequest[]>([])
  const [promos, setPromos] = useState<AdminPromo[]>([])
  const [clientEmails, setClientEmails] = useState<Record<string, string>>({})

  // Переписка по заявкам (только просмотр, для контроля сделок)
  const [messageCounts, setMessageCounts] = useState<Record<string, number>>({})
  const [chatRequest, setChatRequest] = useState<AdminRequest | null>(null)
  const [chatMessages, setChatMessages] = useState<AdminMessage[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  // Какую анкету сейчас редактирует администратор
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null)

  // Состояния для настроек маркетинга и аналитики
  const [gaId, setGaId] = useState('')
  const [adsId, setAdsId] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsMessage, setSettingsMessage] = useState('')

  // Состояния для управления акциями от партнеров (promos)
  const [newPromo, setNewPromo] = useState({
    title: '',
    subtitle: '',
    image_url: '',
    link_url: '',
    sort_order: 0,
    is_active: true,
  })
  const [promoFile, setPromoFile] = useState<File | null>(null)
  const [creatingPromo, setCreatingPromo] = useState(false)
  const [promoMessage, setPromoMessage] = useState('')

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  useEffect(() => {
    const fetchAdminData = async () => {
      const { data: { user } } = await supabase.auth.getUser()

      // 🔒 Жесткая защита: доступ только для твоего личного email
      const ADMIN_EMAIL = '13.pogrebnyak@gmail.com'

      if (!user || user.email !== ADMIN_EMAIL) {
        toast('Доступ запрещен. Только для администратора!', true)
        window.location.href = '/'
        return
      }

      const { data: profilesData } = await supabase
        .from('profiles')
        .select(PROFILE_PUBLIC_COLUMNS)
        .order('created_at', { ascending: false })

      if (profilesData) {
        setProfiles(profilesData as AdminProfile[])
        fetchMemberships(supabase).then(setMemberships)
        // E-mail клиентов закрыт в базе, администратор получает его отдельной функцией
        const clientIds = (profilesData as AdminProfile[]).filter((p) => p.role !== 'specialist').map((p) => p.id)
        if (clientIds.length > 0) {
          const { data: contacts } = await supabase.rpc('admin_profile_contacts', { p_ids: clientIds })
          const map: Record<string, string> = {}
          ;((contacts || []) as { id: string; email: string | null }[]).forEach((c) => {
            if (c.email) map[c.id] = c.email
          })
          setClientEmails(map)
        }
      }

      // Сколько анкет «Продвижения» ждут проверки (если таблицы ещё нет — просто 0)
      const { count: mCount } = await supabase
        .from('marketer_profiles')
        .select('id', { count: 'exact', head: true })
        .eq('moderation_status', 'pending')
      setMarketerPending(mCount || 0)

      const { data: requestsData } = await supabase
        .from('requests')
        .select('*')
        .order('created_at', { ascending: false })

      if (requestsData) setRequests(requestsData as AdminRequest[])

      const { data: msgIds } = await supabase.from('messages').select('request_id')
      if (msgIds) {
        const counts: Record<string, number> = {}
        msgIds.forEach((m: { request_id: string }) => {
          counts[m.request_id] = (counts[m.request_id] || 0) + 1
        })
        setMessageCounts(counts)
      }

      const { data: promosData } = await supabase
        .from('promos')
        .select('*')
        .order('sort_order', { ascending: true })

      if (promosData) setPromos(promosData as AdminPromo[])

      // Загружаем текущие настройки сайта из таблицы site_settings
      const { data: settingsData } = await supabase
        .from('site_settings')
        .select('*')

      if (settingsData) {
        settingsData.forEach((item: { key: string; value: string | null }) => {
          if (item.key === 'ga_measurement_id') setGaId(item.value || '')
          if (item.key === 'google_ads_id') setAdsId(item.value || '')
        })
      }

      setLoading(false)
    }

    fetchAdminData()
  }, [])

  // Функция сохранения настроек аналитики и рекламы в базу
  // Открывает переписку по заявке
  const loadChat = async (req: AdminRequest) => {
    setChatRequest(req)
    setChatLoading(true)
    const { data, error } = await supabase
      .from('messages')
      .select('id, request_id, sender_id, body, created_at')
      .eq('request_id', req.id)
      .order('created_at', { ascending: true })
    if (error) toast('Не удалось загрузить переписку: ' + error.message, true)
    const list = (data || []) as AdminMessage[]
    setChatMessages(list)
    setMessageCounts((prev) => ({ ...prev, [req.id]: list.length }))
    setChatLoading(false)
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    setSettingsMessage('')

    try {
      const ga = gaId.trim() ? cleanGaId(gaId) : ''
      const ads = adsId.trim() ? cleanAdsId(adsId) : ''
      if (ga === null) throw new Error('Номер Google Analytics должен выглядеть так: G-XXXXXXXXXX')
      if (ads === null) throw new Error('Номер Google Ads должен выглядеть так: AW-1234567890')

      const { error: gaError } = await supabase
        .from('site_settings')
        .upsert({ key: 'ga_measurement_id', value: ga }, { onConflict: 'key' })

      if (gaError) throw gaError

      const { error: adsError } = await supabase
        .from('site_settings')
        .upsert({ key: 'google_ads_id', value: ads }, { onConflict: 'key' })

      if (adsError) throw adsError

      setSettingsMessage('Настройки успешно сохранены!')
      setTimeout(() => setSettingsMessage(''), 4000)
    } catch (error: unknown) {
      toast('Ошибка при сохранении настроек: ' + getErrorMessage(error), true)
    } finally {
      setSavingSettings(false)
    }
  }

  // Загрузка картинки акции в отдельный бакет promos (не пересекается с аватарами и портфолио)
  const uploadPromoImage = (file: File): Promise<string> => uploadImage(supabase, 'promos', file)

  // Создание новой акции в таблице promos
  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault()
    setPromoMessage('')

    if (!newPromo.title.trim()) {
      toast('Укажите название акции.', true)
      return
    }

    if (!promoFile && !newPromo.image_url.trim()) {
      toast('Выберите картинку с компьютера или укажите ссылку на картинку.', true)
      return
    }

    setCreatingPromo(true)
    try {
      const finalImageUrl = promoFile
        ? await uploadPromoImage(promoFile)
        : newPromo.image_url.trim()

      const payload = {
        title: newPromo.title.trim(),
        subtitle: newPromo.subtitle.trim() || null,
        image_url: finalImageUrl,
        link_url: newPromo.link_url.trim() || '#',
        sort_order: Number(newPromo.sort_order) || 0,
        is_active: newPromo.is_active,
      }

      const { data, error } = await supabase
        .from('promos')
        .insert(payload)
        .select()
        .single()

      if (error) throw error

      if (data) {
        setPromos((prev) => [...prev, data as AdminPromo].sort((a, b) => a.sort_order - b.sort_order))
      }

      setNewPromo({
        title: '',
        subtitle: '',
        image_url: '',
        link_url: '',
        sort_order: 0,
        is_active: true,
      })
      setPromoFile(null)
      setPromoMessage('Акция добавлена на главную!')
      setTimeout(() => setPromoMessage(''), 4000)
    } catch (error: unknown) {
      toast('Ошибка при добавлении акции: ' + getErrorMessage(error), true)
    } finally {
      setCreatingPromo(false)
    }
  }

  // Переключение активности акции
  const handleTogglePromoActive = async (promo: AdminPromo) => {
    const nextActive = !promo.is_active
    const { error } = await supabase
      .from('promos')
      .update({ is_active: nextActive })
      .eq('id', promo.id)

    if (error) {
      toast('Ошибка при обновлении статуса акции: ' + error.message, true)
      return
    }

    setPromos((prev) => prev.map((item) => (item.id === promo.id ? { ...item, is_active: nextActive } : item)))
  }

  // Удаление акции
  const handleDeletePromo = async (id: string) => {
    if (!window.confirm('Удалить эту акцию?')) return

    const { error } = await supabase.from('promos').delete().eq('id', id)
    if (error) {
      toast('Ошибка при удалении акции: ' + error.message, true)
      return
    }

    setPromos((prev) => prev.filter((item) => item.id !== id))
  }

  // Переключение статуса активности
  const handleToggleActive = async (id: string, currentStatus: boolean) => {
    const newStatus = !currentStatus
    const { error } = await supabase.from('profiles').update({ is_active: newStatus }).eq('id', id)
    if (!error) setProfiles(profiles.map(p => p.id === id ? { ...p, is_active: newStatus } : p))
  }

  // Перевести клиента в специалисты
  const handleMakeSpecialist = async (id: string) => {
    if (!confirm('Сделать этот аккаунт специалистом? Человек увидит в кабинете анкету специалиста и сможет отправить её на проверку.')) return
    const changes = { role: 'specialist', moderation_status: 'draft', is_verified: false, is_active: true }
    const { error } = await supabase.from('profiles').update(changes).eq('id', id)
    if (error) {
      toast('Не получилось: ' + error.message, true)
      return
    }
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...changes } : p)))
  }

  // Безопасное удаление специалиста со сбросом связанных заявок и сообщений
  // Полное удаление аккаунта: заявки, переписка, отзывы и сам вход (функция admin_delete_user в базе)
  const handleDeleteProfile = async (id: string) => {
    if (!window.confirm('Удалить этот аккаунт полностью? Анкета, входящие заявки и переписка будут удалены, войти в кабинет будет нельзя. Отменить нельзя.')) return

    const { error } = await supabase.rpc('admin_delete_user', { p_id: id })
    if (error) {
      const hint = /admin_delete_user/.test(error.message)
        ? ' (похоже, в базе ещё не выполнен SQL-скрипт admin-delete-user.sql)'
        : ''
      toast('Ошибка при удалении: ' + getErrorMessage(error) + hint, true)
      return
    }

    setProfiles((prev) => prev.filter((p) => p.id !== id))
    setRequests((prev) => prev.filter((r) => r.specialist_id !== id))
    toast('Аккаунт и все связанные данные удалены')
  }

  // Удаление одной заявки вместе с перепиской и отзывом по ней (функция admin_delete_request в базе)
  const handleDeleteRequest = async (req: AdminRequest) => {
    const who = req.client_name || 'клиента'
    if (!window.confirm(`Удалить заявку от ${who}? Переписка по ней тоже удалится. Отменить нельзя.`)) return
    const { error } = await supabase.rpc('admin_delete_request', { p_id: req.id })
    if (error) {
      const hint = /admin_delete_request/.test(error.message)
        ? ' (похоже, в базе ещё не выполнен SQL-скрипт admin-edit-delete.sql)'
        : ''
      toast('Не получилось удалить заявку: ' + getErrorMessage(error) + hint, true)
      return
    }
    setRequests((prev) => prev.filter((r) => r.id !== req.id))
    if (chatRequest?.id === req.id) setChatRequest(null)
  }

  // В списке специалистов только специалисты; клиенты отдельным списком ниже
  const specialistProfiles = profiles.filter((p) => p.role === 'specialist')
  // Рекламщики (блогеры, таргетологи…) проверяются на отдельной странице «Продвижение»
  const clientProfiles = profiles.filter((p) => p.role !== 'specialist' && p.role !== 'marketer')

  if (loading) {
    return <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">Загрузка панели админа...</div>
  }

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="flex flex-col md:flex-row items-center justify-between border-b border-zinc-800 pb-6 gap-4">
          <div>
            <h1 className="text-2xl font-light tracking-wide text-amber-100">Панель администратора AZUKITA</h1>
            <p className="text-xs text-zinc-500 uppercase tracking-widest mt-1">Управление анкетами, заявками, Топом и клубом PRO</p>
          </div>
          <div className="flex flex-wrap justify-center md:justify-end items-center gap-2 md:gap-4">
            <Link href="/admin/pay" className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
              <Icon name="coin" className="az-ii" /> AZUKITA PAY
            </Link>
            <Link href="/admin/tickets" className="px-5 py-2.5 bg-zinc-900 border border-amber-500/40 hover:border-amber-500 rounded-full text-xs uppercase tracking-wider text-amber-200 transition">
              <Icon name="crown" className="az-ii" /> Билеты AZUKITA
            </Link>
            <Link href="/admin/events" className="px-5 py-2.5 bg-zinc-900 border border-sky-500/40 hover:border-sky-500 rounded-full text-xs uppercase tracking-wider text-sky-200 transition">
              <Icon name="ticket" className="az-ii" /> Афиша / Импорт
            </Link>
            <Link href="/admin/crm" className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
              CRM заявок
            </Link>
            <Link href="/admin/club" className="px-5 py-2.5 bg-gradient-to-r from-amber-300 to-amber-400 text-zinc-950 font-bold rounded-full text-xs uppercase tracking-wider transition">
              <Icon name="crown" className="az-ii" /> Топ и PRO
            </Link>
            <Link href="/admin/restaurants" className="px-5 py-2.5 bg-zinc-900 border border-amber-500/40 rounded-full text-xs uppercase text-amber-200">🍽 Пригласить ресторан</Link>
            <Link href="/admin/referrals" className="px-5 py-2.5 bg-zinc-900 border border-emerald-500/40 hover:border-emerald-500 rounded-full text-xs uppercase tracking-wider text-emerald-200 transition">
              <Icon name="friends" className="az-ii" /> Ссылки
            </Link>
            <Link href="/tenders" className="px-5 py-2.5 bg-zinc-900 border border-amber-500/40 hover:border-amber-500 rounded-full text-xs uppercase tracking-wider text-amber-200 transition">
              Тендеры
            </Link>
            <Link href="/admin/prokonkurs" className="px-5 py-2.5 bg-zinc-900 border border-amber-500/40 hover:border-amber-500 rounded-full text-xs uppercase tracking-wider text-amber-200 transition">
              Digital и Академия
            </Link>
            <Link href="/admin/promotion" className="px-5 py-2.5 bg-zinc-900 border border-fuchsia-500/40 hover:border-fuchsia-500 rounded-full text-xs uppercase tracking-wider text-fuchsia-200 transition">
              Продвижение{marketerPending > 0 ? ` · ${marketerPending} на проверке` : ''}
            </Link>
            <Link href="/dashboard" className="px-5 py-2.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition">
              Кабинет
            </Link>
          </div>
        </div>

        {/* Очередь модерации анкет */}
        <ModerationQueue
          onProfileModerated={(id, status) =>
            setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, moderation_status: status } : p)))
          }
        />

        {/* Быстрые тендеры: сделки и комиссия */}
        <AdminTenders />

        {/* БЛОК УПРАВЛЕНИЯ GOOGLE АНАЛИТИКОЙ И РЕКЛАМОЙ */}
        <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
          <div className="border-b border-zinc-800 pb-4">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Маркетинг и аналитика (Google)</h2>
            <p className="text-xs text-zinc-500 mt-1">Управляйте ID счетчиков прямо из админки без изменения кода.</p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 uppercase tracking-wider">Google Analytics ID (GA4)</label>
                <input
                  type="text"
                  placeholder="G-XXXXXXXXXX"
                  value={gaId}
                  onChange={(e) => setGaId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50 transition font-mono"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 uppercase tracking-wider">Google Ads ID (опционально)</label>
                <input
                  type="text"
                  placeholder="AW-XXXXXXXXX"
                  value={adsId}
                  onChange={(e) => setAdsId(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50 transition font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-4 pt-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold uppercase tracking-widest text-xs rounded-xl transition shadow-md disabled:opacity-50"
              >
                {savingSettings ? 'Сохранение...' : 'Сохранить настройки'}
              </button>
              {settingsMessage && (
                <span className="text-xs text-emerald-400 font-medium">{settingsMessage}</span>
              )}
            </div>
          </form>
        </section>

        {/* БЛОК УПРАВЛЕНИЯ АКЦИЯМИ ОТ ПАРТНЕРОВ */}
        <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <div>
              <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Акции от партнеров (главная страница)</h2>
              <p className="text-xs text-zinc-500 mt-1">Карточки попадают в карусель акций на главной странице.</p>
            </div>
            <span className="text-xs px-3 py-1 bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20">Всего: {promos.length}</span>
          </div>

          <form onSubmit={handleCreatePromo} className="space-y-4 max-w-3xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 uppercase tracking-wider">Название акции *</label>
                <input
                  type="text"
                  placeholder="Например: Скидка 20% на звук"
                  value={newPromo.title}
                  onChange={(e) => setNewPromo({ ...newPromo, title: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50 transition"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 uppercase tracking-wider">Подзаголовок</label>
                <input
                  type="text"
                  placeholder="Например: При бронировании до конца месяца"
                  value={newPromo.subtitle}
                  onChange={(e) => setNewPromo({ ...newPromo, subtitle: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50 transition"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 uppercase tracking-wider">Картинка с компьютера *</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setPromoFile(e.target.files?.[0] || null)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-amber-500/15 file:text-amber-400 hover:file:bg-amber-500/25 focus:outline-none focus:border-amber-500/50 transition"
                />
                {promoFile && (
                  <p className="text-[11px] text-emerald-400 truncate">Выбран файл: {promoFile.name}</p>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-xs text-zinc-400 uppercase tracking-wider">Ссылка перехода</label>
                <input
                  type="text"
                  placeholder="https://... или /specialist/..."
                  value={newPromo.link_url}
                  onChange={(e) => setNewPromo({ ...newPromo, link_url: e.target.value })}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-200 focus:outline-none focus:border-amber-500/50 transition font-mono"
                />
              </div>
            </div>

            <div className="space-y-2 max-w-md">
              <label className="text-xs text-zinc-500 uppercase tracking-wider">Или прямая ссылка на картинку (если не загружаешь файл)</label>
              <input
                type="url"
                placeholder="https://..."
                value={newPromo.image_url}
                onChange={(e) => setNewPromo({ ...newPromo, image_url: e.target.value })}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/50 transition font-mono"
              />
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="flex items-center gap-2 text-xs text-zinc-300">
                <span>Порядок:</span>
                <input
                  type="number"
                  value={newPromo.sort_order}
                  onChange={(e) => setNewPromo({ ...newPromo, sort_order: Number(e.target.value) })}
                  className="w-20 bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 font-mono"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newPromo.is_active}
                  onChange={(e) => setNewPromo({ ...newPromo, is_active: e.target.checked })}
                  className="rounded border-zinc-700 bg-zinc-950"
                />
                <span>Активна сразу</span>
              </label>
            </div>

            <div className="flex items-center gap-4 pt-2">
              <button
                type="submit"
                disabled={creatingPromo}
                className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold uppercase tracking-widest text-xs rounded-xl transition shadow-md disabled:opacity-50"
              >
                {creatingPromo ? 'Загрузка и сохранение...' : 'Добавить акцию'}
              </button>
              {promoMessage && (
                <span className="text-xs text-emerald-400 font-medium">{promoMessage}</span>
              )}
            </div>
          </form>

          {promos.length > 0 && (
            <div className="overflow-x-auto pt-4 border-t border-zinc-800/80">
              <table className="m-cards w-full text-left text-sm">
                <thead className="text-[10px] uppercase tracking-widest text-zinc-500 border-b border-zinc-800">
                  <tr>
                    <th className="pb-3 font-medium">Карточка</th>
                    <th className="pb-3 font-medium">Порядок</th>
                    <th className="pb-3 font-medium">Статус</th>
                    <th className="pb-3 font-medium text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                  {promos.map((promo) => (
                    <tr key={promo.id} className="hover:bg-zinc-800/20 transition">
                      <td data-full="" className="py-3 flex items-center gap-3">
                        <img
                          src={promo.image_url}
                          alt={promo.title}
                          className="w-12 h-10 rounded-lg object-cover border border-zinc-700"
                        />
                        <div>
                          <div className="font-medium text-amber-100">{promo.title}</div>
                          <div className="text-xs text-zinc-500">{promo.subtitle || '—'}</div>
                        </div>
                      </td>
                      <td data-label="Порядок" className="py-3 font-mono text-xs text-zinc-400">{promo.sort_order}</td>
                      <td data-label="Статус" className="py-3">
                        <span className={`text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border ${promo.is_active ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-zinc-800 text-zinc-500 border-zinc-700'}`}>
                          {promo.is_active ? 'Активна' : 'Скрыта'}
                        </span>
                      </td>
                      <td data-actions="" className="py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleTogglePromoActive(promo)}
                          className="px-4 py-2.5 md:px-3 md:py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs rounded-xl transition"
                        >
                          {promo.is_active ? 'Скрыть' : 'Активировать'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePromo(promo.id)}
                          className="px-4 py-2.5 md:px-3 md:py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs rounded-xl transition"
                        >
                          Удалить
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Управление специалистами */}
        <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Специалисты платформы</h2>
            <span className="text-xs px-3 py-1 bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20">Всего: {specialistProfiles.length}</span>
          </div>

          <div className="overflow-x-auto">
            <table className="m-cards w-full text-left text-sm md:table-fixed">
              <thead className="text-[10px] uppercase tracking-widest text-zinc-500 border-b border-zinc-800">
                <tr>
                  <th className="pb-3 pr-3 font-medium md:w-[29%]">Специалист</th>
                  <th className="pb-3 pr-3 font-medium md:w-[19%]">Категория</th>
                  <th className="pb-3 pr-3 font-medium md:w-[27%]">Статусы</th>
                  <th className="pb-3 font-medium text-right md:w-[25%]">Управление</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                {specialistProfiles.map((p) => {
                  const isActive = p.is_active !== false
                  const isTop = isTopMember(memberships[p.id])
                  return (
                    <tr key={p.id} className="hover:bg-zinc-800/20 transition">
                      <td data-full="" className="py-4 md:pr-3 align-middle"><div className="flex items-center gap-3 min-w-0">
                        <img src={p.avatar_url || 'https://via.placeholder.com/40'} alt="" className="w-10 h-10 shrink-0 rounded-full object-cover border border-zinc-700" />
                        <div className="min-w-0">
                          <div className="font-medium text-amber-100 break-words">
                            {p.full_name || 'Без имени'}
                            {isProMember(memberships[p.id]) ? (
                              <span className="text-xs" title="AZUKITA PRO"><Icon name="crown" className="az-ii" /></span>
                            ) : isTop ? (
                              <span className="text-amber-400 text-xs" title="Топ специалист"><Icon name="task" className="az-ii" /></span>
                            ) : null}
                          </div>
                          <div className="text-xs text-zinc-500">{p.price || 'Цена не указана'}</div>
                        </div>
                        </div>
                      </td>
                      <td data-label="Категория" className="py-4 md:pr-3 text-xs text-zinc-400 uppercase tracking-wider break-words align-middle">{p.category || '—'}</td>
                      <td data-label="Статусы" className="py-4 md:pr-3 align-middle"><div className="flex flex-wrap items-center gap-1.5 justify-end md:justify-start">
                        {isProMember(memberships[p.id]) ? (
                          <span className="text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border bg-amber-300 text-zinc-950 border-amber-200 font-bold">PRO</span>
                        ) : isTop ? (
                          <span className="text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border bg-amber-500/10 text-amber-400 border-amber-500/30">ТОП</span>
                        ) : null}
                        {p.role === 'specialist' && p.moderation_status && (
                          <span className={`text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border ${MODERATION_BADGE[p.moderation_status]?.cls || 'bg-zinc-800 text-zinc-500 border-zinc-700'}`}>
                            {MODERATION_BADGE[p.moderation_status]?.label || p.moderation_status}
                          </span>
                        )}
                        <span className={`text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border ${isActive ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-400 border-amber-500/30'}`}>
                          {isActive ? 'Активен' : 'Скрыт'}
                        </span>
                        </div>
                      </td>
                      <td data-actions="" className="py-4 align-middle"><div className="grid grid-cols-2 gap-2 w-full max-w-[260px] md:ml-auto">
                        <button
                          type="button"
                          onClick={() => setEditingProfileId(p.id)}
                          className="col-span-2 min-h-9 px-2 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs rounded-xl transition"
                        >
                          Редактировать
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(p.id, isActive)}
                          className="min-h-9 px-1 py-2 break-words bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs rounded-xl transition"
                        >
                          {isActive ? 'Приостановить' : 'Активировать'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProfile(p.id)}
                          className="min-h-9 px-1 py-2 break-words bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs rounded-xl transition"
                        >
                          Удалить
                        </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Клиенты */}
        <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Клиенты и рестораны</h2>
            <span className="text-xs px-3 py-1 bg-zinc-800 text-zinc-400 rounded-full border border-zinc-700">Всего: {clientProfiles.length}</span>
          </div>
          <p className="text-xs text-zinc-500">
            Если специалист при регистрации случайно выбрал «Клиент», нажмите «Сделать специалистом». Ему откроется анкета специалиста, и после заполнения она придёт к вам на проверку.
          </p>
          {clientProfiles.length === 0 ? (
            <div className="text-center py-4 text-zinc-500 text-xs uppercase tracking-widest">Клиентов и ресторанов пока нет</div>
          ) : (
            <ul className="divide-y divide-zinc-800/60">
              {clientProfiles.map((p) => (
                <li key={p.id} className="py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div>
                    <div className="text-sm text-amber-100">{p.full_name || 'Без имени'}{p.role === 'restaurant' && <span className="ml-2 text-xs text-emerald-300">🍽 Ресторан</span>}</div>
                    {clientEmails[p.id] && <div className="text-xs text-zinc-400">{clientEmails[p.id]}</div>}
                    {p.created_at && (
                      <div className="text-xs text-zinc-500">
                        Зарегистрирован {new Date(p.created_at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                  {p.role !== 'restaurant' && (
                  <button
                    type="button"
                    onClick={() => handleMakeSpecialist(p.id)}
                    className="px-4 py-2.5 md:px-3 md:py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs rounded-xl transition"
                  >
                    Сделать специалистом
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteProfile(p.id)}
                    className="px-4 py-2.5 md:px-3 md:py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs rounded-xl transition"
                  >
                    Удалить
                  </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Все заявки */}
        <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Входящие заявки со всего сайта</h2>
            <div className="flex items-center gap-3">
              <Link href="/admin/crm" className="py-2 text-xs text-amber-300 hover:text-amber-200 underline underline-offset-4">Открыть в CRM →</Link>
              <span className="text-xs px-3 py-1 bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20">Всего: {requests.length}</span>
            </div>
          </div>

          {requests.length === 0 ? (
            <div className="text-center py-10 text-zinc-500 text-xs uppercase tracking-widest">Заявок пока нет</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="m-cards w-full text-left text-sm">
                <thead className="text-[10px] uppercase tracking-widest text-zinc-500 border-b border-zinc-800">
                  <tr>
                    <th className="pb-3 font-medium">Дата</th>
                    <th className="pb-3 font-medium">Клиент</th>
                    <th className="pb-3 font-medium">Телефон</th>
                    <th className="pb-3 font-medium">Дата события</th>
                    <th className="pb-3 font-medium">Кому направлена</th>
                    <th className="pb-3 font-medium">Комментарий</th>
                    <th className="pb-3 font-medium">Переписка</th>
                    <th className="pb-3 font-medium text-right">Удалить</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                  {requests.map((req) => {
                    const targetSpecialist = profiles.find(p => p.id === req.specialist_id)
                    return (
                      <tr key={req.id} className="hover:bg-zinc-800/20 transition">
                        <td data-label="Дата" className="py-4 text-xs text-zinc-500 font-mono">{new Date(req.created_at).toLocaleDateString()}</td>
                        <td data-label="Клиент" className="py-4 font-medium text-amber-100">{req.client_name}</td>
                        <td data-label="Телефон" className="py-4 font-mono text-emerald-400">{req.client_phone}</td>
                        <td data-label="Дата события" className="py-4 font-mono">{req.event_date}</td>
                        <td data-label="Кому направлена" className="py-4 text-xs text-amber-300">{targetSpecialist?.full_name || 'Специалист'}</td>
                        <td data-label="Комментарий" className="py-4 text-zinc-400 text-xs max-w-xs truncate">{req.message || '—'}</td>
                        <td data-label="Переписка" className="py-4">
                          <button
                            type="button"
                            onClick={() => loadChat(req)}
                            className="px-4 py-2.5 md:px-3 md:py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs rounded-xl transition whitespace-nowrap"
                          >
                            <Icon name="chat" className="az-ii" /> Чат ({messageCounts[req.id] || 0})
                          </button>
                        </td>
                        <td data-actions="" className="py-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteRequest(req)}
                            className="px-4 py-2.5 md:px-3 md:py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs rounded-xl transition"
                          >
                            Удалить
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {editingProfileId && (
        <AdminProfileEditor
          profileId={editingProfileId}
          onClose={() => setEditingProfileId(null)}
          onSaved={(saved) => {
            setProfiles((prev) =>
              prev.map((p) =>
                p.id === saved.id
                  ? { ...p, full_name: saved.full_name, category: saved.category, price: saved.price, avatar_url: saved.avatar_url }
                  : p
              )
            )
            setEditingProfileId(null)
          }}
        />
      )}

      {/* Просмотр переписки по заявке */}
      {chatRequest && (() => {
        const specialistName =
          profiles.find((p) => p.id === chatRequest.specialist_id)?.full_name || 'Специалист'
        const clientName = chatRequest.client_name || 'Клиент'
        return (
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-0 md:p-4 z-50"
            onClick={() => setChatRequest(null)}
          >
            <div
              className="bg-zinc-900 md:border border-zinc-800 rounded-none md:rounded-3xl max-w-lg w-full h-[100dvh] md:h-[600px] md:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 border-b border-zinc-800 flex justify-between items-start gap-3 bg-zinc-950">
                <div>
                  <h3 className="text-sm font-medium text-amber-100">
                    {clientName} ↔ {specialistName}
                  </h3>
                  <p className="text-[10px] text-zinc-500 uppercase tracking-widest mt-0.5">
                    Событие: {chatRequest.event_date} · только просмотр
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => loadChat(chatRequest)}
                    className="w-11 h-11 flex items-center justify-center rounded-full text-zinc-500 hover:text-zinc-300 text-base"
                    title="Обновить"
                  >
                    ⟳
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatRequest(null)}
                    aria-label="Закрыть"
                    className="w-11 h-11 flex items-center justify-center rounded-full text-zinc-500 hover:text-zinc-300 text-lg"
                  >
                    <Icon name="x" className="az-ii" />
                  </button>
                </div>
              </div>

              <div className="flex-1 p-6 overflow-y-auto space-y-4">
                {chatLoading ? (
                  <div className="text-center py-20 text-zinc-600 text-xs uppercase tracking-widest">Загрузка...</div>
                ) : chatMessages.length === 0 ? (
                  <div className="text-center py-20 text-zinc-600 text-xs uppercase tracking-widest">Сообщений пока нет</div>
                ) : (
                  chatMessages.map((msg) => {
                    const fromSpecialist = msg.sender_id === chatRequest.specialist_id
                    return (
                      <div key={msg.id} className={`flex flex-col ${fromSpecialist ? 'items-end' : 'items-start'}`}>
                        <span className="text-[10px] text-zinc-500 mb-1 px-1">
                          {fromSpecialist ? specialistName : clientName}
                        </span>
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                            fromSpecialist
                              ? 'bg-amber-500/20 text-amber-100 rounded-br-none'
                              : 'bg-zinc-800 text-zinc-100 rounded-bl-none'
                          }`}
                        >
                          {msg.body}
                        </div>
                        <span className="text-[9px] text-zinc-600 mt-1 px-1">
                          {new Date(msg.created_at).toLocaleString([], {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )
      })()}
    </main>
  )
}