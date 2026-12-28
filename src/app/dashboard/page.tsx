'use client'

import { toast } from '@/components/ui/Toaster'
import Link from 'next/link'
import ProfileContacts from '@/components/ProfileContacts'
import { PROFILE_PUBLIC_COLUMNS } from '@/lib/profileColumns'
import { createBrowserClient } from '@/lib/supabaseBrowser'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { uploadImage, toBrowserFriendly } from '@/lib/uploadImage'
import AvatarCropper from '@/components/AvatarCropper'
import { SPECIALIST_CATEGORIES, isAzukitaProfile, parseCategories, joinCategories, stripHiddenCategories } from '@/lib/categories'
import { statusLabel as requestStatusLabel, OPEN_STATUSES, CLOSED_STATUSES, isDealCheckStatus } from '@/lib/requestStatus'
import { LoyaltySettings, MyPoints, RequestPoints } from '@/components/Loyalty'
import ReferralCard from '@/components/ReferralCard'
import DealCheck from '@/components/DealCheck'
import AgreementSettings from '@/components/AgreementSettings'
import MarketerCabinet from '@/components/promotion/MarketerCabinet'
import ChatWindow from '@/components/chat/ChatWindow'
import { useCurrentUser } from '@/lib/useCurrentUser'
import { needsRoleChoice } from '@/lib/googleAuth'
import PasswordInput from '@/components/PasswordInput'
import { SPECIALIST_TABS, type SpecialistTab } from '@/components/nav/links'
import {
  orderAmount,
  formatPoints,
  pointsText,
  type LoyaltyEntry,
  type LoyaltyProgram,
} from '@/lib/loyalty'
import Icon, { IconText } from '@/components/ui/Icon'

interface RequestItem {
  id: string
  specialist_id: string
  client_id: string | null
  service_id: string | null
  client_name: string
  client_phone: string
  event_date: string
  city: string | null
  budget: string | null
  offered_price: string | null
  message: string | null
  status: string
  created_at: string
  proposed_date?: string | null
  proposed_price?: string | null
  proposal_note?: string | null
  reject_reason?: string | null
  deal_amount?: number | null
  loyalty_discount?: number | string | null
  kind?: string | null
}

// Что специалист сейчас заполняет по заявке: отказ, другое предложение или завершение
type RequestAction = { id: string; kind: 'reject' | 'propose' | 'complete' }

const REJECT_REASONS = ['Занят на эту дату', 'Не мой формат', 'Слишком далеко', 'Другое']

interface ServiceItem {
  id: string
  specialist_id: string
  title: string
  category: string
  city: string | null
  price_label: string | null
  description: string | null
  is_active: boolean
  moderation_status?: string | null
  moderation_note?: string | null
}



// Заголовки вкладок кабинета специалиста
const TAB_INFO: Record<SpecialistTab, { icon: string; title: string; hint: string }> = {
  overview: { icon: '⌂', title: 'Обзор', hint: 'Ваш рабочий центр AZUKITA PRO' },
  requests: { icon: '📥', title: 'Заявки и чаты', hint: 'Новые заявки, переписка с клиентами, подтверждения и соглашения' },
  profile: { icon: '👤', title: 'Анкета', hint: 'Фото, имя, категории, цена, описание и портфолио' },
  packages: { icon: '📦', title: 'Пакеты услуг', hint: 'Варианты ваших услуг с ценами. Нажмите на пакет, чтобы открыть описание' },
  clients: { icon: '🤝', title: 'Клиенты и CRM', hint: 'Свои клиенты по ссылке, программа лояльности и история заказов' },
  settings: { icon: '⚙️', title: 'Настройки', hint: 'Уведомления в Telegram, соглашение с клиентом и пароль' },
}

// useSearchParams требует Suspense вокруг страницы
export default function DashboardPage() {
  return (
    <Suspense fallback={<CabinetLoading />}>
      <Dashboard />
    </Suspense>
  )
}

function CabinetLoading() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-zinc-500 uppercase tracking-widest text-xs">
      Загрузка кабинета...
    </div>
  )
}

function Dashboard() {
  const tabParam = useSearchParams().get('tab')
  const isAdmin = Boolean(useCurrentUser().user?.is_admin)
  const tab: SpecialistTab = (SPECIALIST_TABS as readonly string[]).includes(tabParam || '')
    ? (tabParam as SpecialistTab)
    : 'overview'
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [portfolioProgress, setPortfolioProgress] = useState<{ done: number; total: number } | null>(null)
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)

  const [profile, setProfile] = useState({
    full_name: '',
    category: 'Ведущий',
    price: '',
    description: '',
    avatar_url: '',
    portfolio_images: [] as string[],
    role: 'client',
  })

  // Проверка анкеты администратором
  const [moderation, setModeration] = useState<{
    status: string
    note: string | null
    hasPendingChanges: boolean
  }>({ status: 'approved', note: null, hasPendingChanges: false })

  // Пакеты / услуги специалиста
  const [services, setServices] = useState<ServiceItem[]>([])
  const [newService, setNewService] = useState({
    title: '',
    city: 'Costa Blanca',
    price_label: '',
    description: '',
  })
  const [creatingService, setCreatingService] = useState(false)
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null)
  const [editService, setEditService] = useState({
    title: '',
    city: '',
    price_label: '',
    description: '',
  })
  const [savingService, setSavingService] = useState(false)
  // Пакеты свёрнуты в строку; открытый пакет показывает описание и кнопки
  const [openServiceId, setOpenServiceId] = useState<string | null>(null)
  const [newServiceOpen, setNewServiceOpen] = useState(false)

  // Смена пароля (вкладка «Настройки»)
  const [newPassword, setNewPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordDone, setPasswordDone] = useState(false)

  // Состояния для заявок, статусов, отзывов и чата
  const [requests, setRequests] = useState<RequestItem[]>([])
  const [offeredPrices, setOfferedPrices] = useState<Record<string, string>>({})
  const [requestAction, setRequestAction] = useState<RequestAction | null>(null)
  const [actionReason, setActionReason] = useState(REJECT_REASONS[0])
  const [actionText, setActionText] = useState('')
  const [actionDate, setActionDate] = useState('')
  const [actionPrice, setActionPrice] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [specialistNames, setSpecialistNames] = useState<Record<string, string>>({})
  // Клиенты, пришедшие по моей реферальной ссылке (без комиссии)
  const [ownClients, setOwnClients] = useState<Set<string>>(new Set())
  // Соглашения по заявкам (request_id → подписал ли клиент) и включено ли соглашение у меня как специалиста
  const [agreements, setAgreements] = useState<Record<string, { clientSigned: boolean }>>({})
  // Комнаты праздника по заявкам: id заявки → id комнаты (supabase/event-rooms.sql)
  const [roomByRequest, setRoomByRequest] = useState<Record<string, string>>({})
  const [agreementOn, setAgreementOn] = useState(false)
  const [activeChatRequest, setActiveChatRequest] = useState<RequestItem | null>(null)

  const [reviewForRequestId, setReviewForRequestId] = useState<string | null>(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)

  // Уведомления в Telegram
  const [telegram, setTelegram] = useState<{ available: boolean; linked: boolean }>({
    available: false,
    linked: false,
  })
  const [telegramBusy, setTelegramBusy] = useState(false)
  const [telegramChecked, setTelegramChecked] = useState(false)

  // Программа лояльности (если SQL ещё не запущен в Supabase, блоки просто не показываются)
  const [loyaltyReady, setLoyaltyReady] = useState(false)
  const [myLoyalty, setMyLoyalty] = useState<LoyaltyProgram | null>(null)
  const [loyaltyEntries, setLoyaltyEntries] = useState<LoyaltyEntry[]>([])
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<Record<string, LoyaltyProgram>>({})
  const [telegramWaiting, setTelegramWaiting] = useState(false)

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  // Баллы: мои движения (как клиента и как специалиста) и настройки программ специалистов
  const loadLoyalty = async (uid: string, specialistIds: string[]) => {
    const [ledgerRes, programsRes] = await Promise.all([
      supabase
        .from('loyalty_ledger')
        .select('*')
        .or(`client_id.eq.${uid},specialist_id.eq.${uid}`)
        .order('created_at', { ascending: false }),
      supabase.from('loyalty_programs').select('specialist_id, enabled, percent').in('specialist_id', specialistIds),
    ])
    if (ledgerRes.error || programsRes.error) {
      setLoyaltyReady(false)
      return
    }
    setLoyaltyReady(true)
    setLoyaltyEntries((ledgerRes.data || []) as LoyaltyEntry[])
    const map: Record<string, LoyaltyProgram> = {}
    ;((programsRes.data || []) as LoyaltyProgram[]).forEach((p) => {
      map[p.specialist_id] = p
    })
    setLoyaltyPrograms(map)
    setMyLoyalty(map[uid] || null)
  }


  // Загружает статус проверки анкеты и изменения, которые ждут одобрения администратора
  const loadModeration = async (uid: string) => {
    const [{ data: statusRow }, { data: pendingRow }] = await Promise.all([
      supabase.from('profiles').select('moderation_status, moderation_note').eq('id', uid).maybeSingle(),
      supabase.from('profile_pending_changes').select('changes').eq('profile_id', uid).maybeSingle(),
    ])
    setModeration({
      status: statusRow?.moderation_status || 'approved',
      note: statusRow?.moderation_note || null,
      hasPendingChanges: Boolean(pendingRow),
    })
    return (pendingRow?.changes as Record<string, unknown> | undefined) || null
  }

  useEffect(() => {
    const fetchProfileAndRequests = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        window.location.href = '/auth'
        return
      }
      // Вошёл через Google и ещё не выбрал роль — сначала выбор роли
      if (await needsRoleChoice(supabase, user.id)) {
        window.location.replace('/auth/choose-role')
        return
      }
      setUserId(user.id)

      // Загрузка профиля и роли
      const { data: profileData } = await supabase
        .from('profiles')
        .select(PROFILE_PUBLIC_COLUMNS)
        .eq('id', user.id)
        .single()

      let currentRole = 'client'
      if (profileData) {
        currentRole = profileData.role || 'client'
        // Если есть изменения, которые ещё ждут проверки, показываем в форме именно их
        const pending = currentRole === 'specialist' ? await loadModeration(user.id) : null
        const merged = { ...profileData, ...(pending || {}) }
        setProfile({
          full_name: merged.full_name || '',
          category: merged.category || 'Ведущий',
          price: merged.price || '',
          description: merged.description || '',
          avatar_url: merged.avatar_url || '',
          portfolio_images: merged.portfolio_images || [],
          role: currentRole,
        })
      }

      if (currentRole === 'specialist') {
        const { data: servicesData } = await supabase
          .from('services')
          .select('*')
          .eq('specialist_id', user.id)
          .order('created_at', { ascending: false })
        setServices(servicesData || [])
      }

      // Все заявки, где человек участник: и входящие (он специалист), и отправленные им самим.
      // Специалист тоже может заказать услугу у другого специалиста — тогда он здесь клиент.
      const res = await supabase
        .from('requests')
        .select('*')
        .or(`client_id.eq.${user.id},specialist_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
      const list = (res.data || []) as RequestItem[]
      setRequests(list)


      const priceMap: Record<string, string> = {}
      list.forEach((item) => {
        priceMap[item.id] = item.offered_price || item.budget || ''
      })
      setOfferedPrices(priceMap)

      // Имена специалистов для заявок, которые человек отправил сам
      const specialistIds = [
        ...new Set(list.filter((r) => r.specialist_id !== user.id).map((r) => r.specialist_id)),
      ]
      if (specialistIds.length > 0) {
        const { data: names } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', specialistIds)
        const map: Record<string, string> = {}
        ;(names || []).forEach((n: { id: string; full_name: string | null }) => {
          if (n.full_name) map[n.id] = n.full_name
        })
        setSpecialistNames(map)
      }

      await loadLoyalty(user.id, [...specialistIds, user.id])

      // Соглашения по моим заявкам (если SQL не запущен — пусто)
      const [agrRes, tplRes] = await Promise.all([
        list.length
          ? supabase.from('request_agreements').select('request_id, client_signed_at').in('request_id', list.map((r) => r.id))
          : Promise.resolve({ data: [], error: null }),
        currentRole === 'specialist'
          ? supabase.from('agreement_templates').select('enabled').eq('specialist_id', user.id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ])
      if (!agrRes.error) {
        const amap: Record<string, { clientSigned: boolean }> = {}
        ;((agrRes.data || []) as { request_id: string; client_signed_at: string | null }[]).forEach(
          (a) => (amap[a.request_id] = { clientSigned: Boolean(a.client_signed_at) })
        )
        setAgreements(amap)
      }
      setAgreementOn(Boolean((tplRes.data as { enabled: boolean } | null)?.enabled))

      // Комнаты праздника, открытые по моим заявкам (если SQL не запущен — пусто)
      if (list.length) {
        const { data: rooms, error: roomsError } = await supabase
          .from('event_rooms')
          .select('id, request_id')
          .in('request_id', list.map((r) => r.id))
        if (!roomsError) {
          const rmap: Record<string, string> = {}
          ;((rooms || []) as { id: string; request_id: string }[]).forEach((r) => (rmap[r.request_id] = r.id))
          setRoomByRequest(rmap)
        }
      }

      // Свои клиенты (пришли по реферальной ссылке): заявки от них без комиссии
      if (currentRole === 'specialist') {
        const { data: refs } = await supabase.from('referrals').select('client_id').eq('specialist_id', user.id)
        setOwnClients(new Set(((refs || []) as { client_id: string }[]).map((r) => r.client_id)))
      }

      setLoading(false)
    }

    fetchProfileAndRequests()
  }, [])

  // Статус Telegram-уведомлений
  const loadTelegramStatus = async () => {
    try {
      const res = await fetch('/api/telegram/link', { cache: 'no-store' })
      if (!res.ok) return null
      const data = (await res.json()) as { available: boolean; linked: boolean }
      setTelegram(data)
      return data
    } catch {
      return null
    }
  }

  useEffect(() => {
    fetch('/api/telegram/link', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setTelegram(data)
      })
      .catch(() => {})
      .finally(() => setTelegramChecked(true))
  }, [])

  // Пока человек подключает бота в Telegram, проверяем, не появилась ли привязка
  useEffect(() => {
    if (!telegramWaiting) return
    let tries = 0
    const timer = setInterval(async () => {
      tries += 1
      const data = await loadTelegramStatus()
      if (data?.linked || tries > 60) {
        setTelegramWaiting(false)
      }
    }, 3000)
    return () => clearInterval(timer)
  }, [telegramWaiting])

  const handleConnectTelegram = async () => {
    // Окно открываем сразу (по клику), иначе браузер может его заблокировать
    const win = window.open('', '_blank')
    setTelegramBusy(true)
    try {
      const res = await fetch('/api/telegram/link', { method: 'POST' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) throw new Error()
      if (win) win.location.href = data.url
      else window.location.href = data.url
      setTelegramWaiting(true)
    } catch {
      win?.close()
      toast('Не получилось создать ссылку для Telegram. Попробуйте ещё раз.', true)
    } finally {
      setTelegramBusy(false)
    }
  }

  const handleDisconnectTelegram = async () => {
    if (!window.confirm('Отключить уведомления в Telegram?')) return
    setTelegramBusy(true)
    try {
      await fetch('/api/telegram/link', { method: 'DELETE' })
      await loadTelegramStatus()
    } finally {
      setTelegramBusy(false)
    }
  }

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId || !newService.title.trim()) return

    setCreatingService(true)
    try {
      const { data, error } = await supabase
        .from('services')
        .insert([
          {
            specialist_id: userId,
            title: newService.title.trim(),
            category: profile.category || 'Ведущий',
            city: newService.city.trim() || 'Costa Blanca',
            price_label: newService.price_label.trim() || 'По запросу',
            description: newService.description.trim() || null,
            is_active: true,
          },
        ])
        .select()
        .single()

      if (error) throw error

      if (data) {
        setServices((prev) => [data as ServiceItem, ...prev])
        setNewServiceOpen(false)
        setNewService({
          title: '',
          city: 'Costa Blanca',
          price_label: '',
          description: '',
        })
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ошибка создания пакета'
      toast(msg, true)
    } finally {
      setCreatingService(false)
    }
  }

  const handleToggleServiceActive = async (service: ServiceItem) => {
    const nextActive = !service.is_active
    const { error } = await supabase
      .from('services')
      .update({ is_active: nextActive })
      .eq('id', service.id)

    if (!error) {
      setServices((prev) =>
        prev.map((s) => (s.id === service.id ? { ...s, is_active: nextActive } : s))
      )
    }
  }

  const startEditService = (service: ServiceItem) => {
    setEditingServiceId(service.id)
    setEditService({
      title: service.title || '',
      city: service.city || '',
      price_label: service.price_label || '',
      description: service.description || '',
    })
  }

  const cancelEditService = () => {
    setEditingServiceId(null)
  }

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingServiceId || !editService.title.trim()) return

    setSavingService(true)
    try {
      const { data, error } = await supabase
        .from('services')
        .update({
          title: editService.title.trim(),
          city: editService.city.trim() || 'Costa Blanca',
          price_label: editService.price_label.trim() || 'По запросу',
          description: editService.description.trim() || null,
        })
        .eq('id', editingServiceId)
        .select()
        .single()

      if (error) throw error

      if (data) {
        setServices((prev) =>
          prev.map((s) => (s.id === editingServiceId ? (data as ServiceItem) : s))
        )
      }
      setEditingServiceId(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ошибка сохранения пакета'
      toast('Не получилось сохранить пакет: ' + msg, true)
    } finally {
      setSavingService(false)
    }
  }

  const handleDeleteService = async (serviceId: string) => {
    if (!window.confirm('Удалить этот пакет услуг?')) return
    const { error } = await supabase.from('services').delete().eq('id', serviceId)
    if (!error) {
      setServices((prev) => prev.filter((s) => s.id !== serviceId))
    }
  }

  const reloadLoyalty = async () => {
    if (!userId) return
    await loadLoyalty(userId, [...new Set([...requests.map((r) => r.specialist_id), userId])])
  }

  const handleSaveLoyalty = async (next: { enabled: boolean; percent: number }) => {
    if (!userId) return false
    const { data, error } = await supabase
      .from('loyalty_programs')
      .upsert({ specialist_id: userId, enabled: next.enabled, percent: next.percent }, { onConflict: 'specialist_id' })
      .select('specialist_id, enabled, percent')
      .single()
    if (error || !data) {
      toast('Не получилось сохранить программу лояльности: ' + (error?.message || 'попробуйте ещё раз'), true)
      return false
    }
    setMyLoyalty(data as LoyaltyProgram)
    setLoyaltyPrograms((prev) => ({ ...prev, [userId]: data as LoyaltyProgram }))
    return true
  }

  // Клиент списывает баллы в заявке (0 — вернуть баллы)
  const handleApplyPoints = async (req: RequestItem, points: number) => {
    if (!userId) return false
    const before = Number(req.loyalty_discount || 0)
    const { data, error } = await supabase.rpc('loyalty_apply', {
      p_request_id: req.id,
      p_points: points,
    })
    if (error) {
      toast(error.message, true)
      return false
    }
    const discount = Number(data || 0)
    setRequests((prev) => prev.map((r) => (r.id === req.id ? { ...r, loyalty_discount: discount } : r)))
    await reloadLoyalty()

    // Пишем в чат заявки, чтобы специалист сразу увидел скидку (и получил уведомление в Telegram)
    if (discount !== before) {
      const body =
        discount > 0
          ? `💎 Клиент списал ${pointsText(discount)} по программе лояльности: скидка ${formatPoints(discount)} € в этой заявке.`
          : '💎 Клиент вернул баллы: скидки по программе лояльности в этой заявке больше нет.'
      const { data: saved } = await supabase
        .from('messages')
        .insert([{ request_id: req.id, sender_id: userId, receiver_id: req.specialist_id, body }])
        .select('id')
        .single()
      if (saved?.id) {
        fetch('/api/telegram/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageId: saved.id }),
          keepalive: true,
        }).catch(() => {})
      }
    }
    return true
  }

  const handleUpdateRequestStatus = async (
    requestId: string,
    nextStatus: string,
    extra: Partial<RequestItem> = {}
  ): Promise<boolean> => {
    const target = requests.find((r) => r.id === requestId)
    // Цену предлагает только специалист; клиент меняет лишь статус (отмена)
    const iAmSpecialist = target?.specialist_id === userId
    const customPrice = iAmSpecialist
      ? offeredPrices[requestId]?.trim() || null
      : target?.offered_price ?? null

    // Программа лояльности: баллы считаются от цены, поэтому она должна быть указана цифрами
    if (
      nextStatus === 'completed' &&
      iAmSpecialist &&
      myLoyalty?.enabled &&
      target?.client_id &&
      orderAmount({ offered_price: extra.offered_price ?? customPrice, budget: target.budget }) == null
    ) {
      toast('Укажите итоговую цену заказа цифрами (например, 500), чтобы клиенту начислились баллы.', true)
      return false
    }

    const { error } = await supabase
      .from('requests')
      .update({
        status: nextStatus,
        ...(iAmSpecialist ? { offered_price: customPrice } : {}),
        ...extra,
        updated_at: new Date().toISOString(),
      })
      .eq('id', requestId)

    if (error) {
      toast(
        'Ошибка обновления статуса: ' +
          error.message +
          (error.message.includes('column') ? ' (нужно выполнить SQL-скрипт в Supabase)' : ''), true
      )
      return false
    }

    setRequests((prev) =>
      prev.map((r) =>
        r.id === requestId ? { ...r, status: nextStatus, offered_price: customPrice, ...extra } : r
      )
    )

    // Статус влияет на баллы (начисление при «Выполнена», возврат при отмене)
    if (loyaltyReady && ['completed', 'cancelled', 'rejected'].includes(nextStatus)) {
      reloadLoyalty()
    }

    // Сообщаем второй стороне в Telegram (если привязан и у заявки есть аккаунт клиента); ошибки не мешают работе
    if (!iAmSpecialist || target?.client_id) {
      fetch('/api/telegram/notify-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId }),
      }).catch(() => {})
    }
    return true
  }

  const openRequestAction = (req: RequestItem, kind: RequestAction['kind']) => {
    if (requestAction?.id === req.id && requestAction.kind === kind) {
      setRequestAction(null)
      return
    }
    setRequestAction({ id: req.id, kind })
    setActionReason(REJECT_REASONS[0])
    setActionText('')
    setActionDate(req.event_date || '')
    setActionPrice(
      kind === 'complete' ? String(orderAmount(req) ?? '') : req.offered_price || req.budget || ''
    )
  }

  const submitRequestAction = async () => {
    if (!requestAction) return
    const { id, kind } = requestAction
    const req = requests.find((r) => r.id === id)
    if (!req) return
    let ok = false
    setActionBusy(true)
    if (kind === 'reject') {
      const reason =
        actionReason === 'Другое' ? actionText.trim() || 'Другое' : actionReason + (actionText.trim() ? `: ${actionText.trim()}` : '')
      ok = await handleUpdateRequestStatus(id, 'rejected', { reject_reason: reason })
    } else if (kind === 'propose') {
      const dateChanged = actionDate && actionDate !== req.event_date
      const price = actionPrice.trim()
      if (!dateChanged && !price) {
        toast('Укажите другую дату или цену', true)
        setActionBusy(false)
        return
      }
      ok = await handleUpdateRequestStatus(id, 'review', {
        proposed_date: dateChanged ? actionDate : null,
        proposed_price: price || null,
        proposal_note: actionText.trim() || null,
      })
    } else {
      const amount = Number(actionPrice.replace(',', '.').replace(/\s/g, ''))
      if (!(amount > 0)) {
        toast('Укажите сумму сделки числом, например 1500', true)
        setActionBusy(false)
        return
      }
      // Итоговая сумма становится и ценой заказа: от неё считаются баллы лояльности
      ok = await handleUpdateRequestStatus(id, 'completed', { deal_amount: amount, offered_price: String(amount) })
    }
    setActionBusy(false)
    if (ok) setRequestAction(null)
  }

  // Клиент отвечает на предложение специалиста
  const answerProposal = async (req: RequestItem, agree: boolean) => {
    if (agree) {
      await handleUpdateRequestStatus(req.id, 'accepted', {
        ...(req.proposed_date ? { event_date: req.proposed_date } : {}),
        ...(req.proposed_price ? { offered_price: req.proposed_price } : {}),
      })
    } else if (window.confirm('Отказаться от предложения? Заявка будет отменена.')) {
      await handleUpdateRequestStatus(req.id, 'cancelled')
    }
  }

  const handleSubmitReview = async (e: React.FormEvent, reqItem: RequestItem) => {
    e.preventDefault()
    if (!userId) return

    setSubmittingReview(true)
    try {
      const authorName =
        profile.full_name?.trim() || reqItem.client_name?.trim() || 'Клиент AZUKITA'

      const { error } = await supabase.from('reviews').insert([
        {
          request_id: reqItem.id,
          specialist_id: reqItem.specialist_id,
          client_id: userId,
          author_name: authorName,
          rating: reviewRating,
          comment: reviewComment.trim() || null,
        },
      ])

      if (error) throw error

      toast('Спасибо! Отзыв сохранён.')
      setReviewForRequestId(null)
      setReviewRating(5)
      setReviewComment('')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Ошибка отправки отзыва'
      toast(msg, true)
    } finally {
      setSubmittingReview(false)
    }
  }

  // Сразу записывает поля профиля в базу и проверяет, что строка действительно обновилась
  const persistProfileFields = async (fields: Record<string, unknown>) => {
    if (!userId) throw new Error('Пользователь не авторизован')
    const { data, error } = await supabase
      .from('profiles')
      .update(fields)
      .eq('id', userId)
      .select('id')
    if (error) throw error
    if (!data || data.length === 0) {
      throw new Error('Профиль не обновился в базе (нет прав на изменение профиля)')
    }
    await loadModeration(userId)
  }

  // Загрузка аватарки
  // Шаг 1: выбрали файл — открываем окно, где можно выбрать расположение фото в кружке
  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    try {
      if (!input.files || input.files.length === 0) return
      setUploading(true)
      // Фото с iPhone (HEIC) сначала переводим в JPEG, иначе браузер не сможет его показать
      const file = await toBrowserFriendly(input.files[0])
      setCropSrc(URL.createObjectURL(file))
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Ошибка открытия фото'
      toast('Ошибка загрузки фото: ' + msg, true)
    } finally {
      setUploading(false)
      input.value = '' // чтобы можно было снова выбрать тот же файл
    }
  }

  const closeCropper = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc)
    setCropSrc(null)
  }

  // Шаг 2: пользователь выбрал расположение — загружаем обрезанное фото и сразу сохраняем в профиль
  const handleAvatarCropped = async (croppedFile: File) => {
    try {
      setUploading(true)
      if (!userId) throw new Error('Пользователь не авторизован')
      // Каждый пользователь грузит в свою папку, имя файла всегда уникальное
      const publicUrl = await uploadImage(supabase, 'avatars', croppedFile, userId)

      // Сохраняем аватарку в профиль сразу, без кнопки «Сохранить»
      await persistProfileFields({ avatar_url: publicUrl })
      setProfile((prev) => ({ ...prev, avatar_url: publicUrl }))
      closeCropper()
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Ошибка загрузки фото'
      toast('Ошибка загрузки фото: ' + msg, true)
    } finally {
      setUploading(false)
    }
  }

  // Загрузка фото в портфолио (бакет portfolio). Можно выбрать сразу несколько файлов.
  const handlePortfolioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const files = input.files ? Array.from(input.files) : []
    if (files.length === 0) return
    if (!userId) {
      toast('Пользователь не авторизован', true)
      return
    }

    setUploading(true)
    const uploaded: string[] = []
    const failed: string[] = []
    try {
      // Грузим по одному, чтобы показывать прогресс и не упираться в лимиты хранилища
      for (let i = 0; i < files.length; i++) {
        setPortfolioProgress({ done: i, total: files.length })
        try {
          uploaded.push(await uploadImage(supabase, 'portfolio', files[i], userId))
        } catch (error: unknown) {
          const msg = error instanceof Error ? error.message : 'ошибка загрузки'
          failed.push(`${files[i].name}: ${msg}`)
        }
      }

      if (uploaded.length > 0) {
        const nextImages = [...profile.portfolio_images, ...uploaded]
        await persistProfileFields({ portfolio_images: nextImages })
        setProfile((prev) => ({ ...prev, portfolio_images: nextImages }))
      }
      if (failed.length > 0) {
        toast('Не удалось загрузить фото:\n' + failed.join('\n'), true)
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Ошибка загрузки фото в портфолио'
      toast('Ошибка загрузки фото в портфолио: ' + msg, true)
    } finally {
      setUploading(false)
      setPortfolioProgress(null)
      // Сбрасываем выбор, чтобы те же файлы можно было выбрать снова
      input.value = ''
    }
  }

  const removePortfolioImage = async (indexToRemove: number) => {
    const nextImages = profile.portfolio_images.filter((_, index) => index !== indexToRemove)
    try {
      await persistProfileFields({ portfolio_images: nextImages })
      setProfile((prev) => ({ ...prev, portfolio_images: nextImages }))
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Ошибка удаления фото'
      toast('Ошибка удаления фото: ' + msg, true)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast('Пароль должен быть не короче 6 символов', true)
      return
    }
    setPasswordBusy(true)
    const { error } = await supabase.auth.updateUser({ password: newPassword })
    setPasswordBusy(false)
    if (error) {
      toast('Не получилось сменить пароль: ' + error.message, true)
      return
    }
    setNewPassword('')
    setPasswordDone(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const nextCategory = isAzukitaProfile(user.id)
      ? profile.category
      : joinCategories(stripHiddenCategories(profile.category))

    if (profile.role === 'specialist' && parseCategories(nextCategory).length === 0) {
      toast('Выберите хотя бы одну категорию', true)
      return
    }
    setSaving(true)

    const { data: updated, error } = await supabase
      .from('profiles')
      .update({
        full_name: profile.full_name,
        category: nextCategory,
        price: profile.price,
        description: profile.description,
        avatar_url: profile.avatar_url,
        portfolio_images: profile.portfolio_images,
      })
      .eq('id', user.id)
      .select('id')

    setSaving(false)

    if (!error && (!updated || updated.length === 0)) {
      toast('Ошибка при сохранении: профиль не обновился в базе (нет прав на изменение профиля)', true)
    } else if (error) {
      toast('Ошибка при сохранении: ' + error.message, true)
    } else {
      await loadModeration(user.id)
      toast('Анкета сохранена и отправлена на проверку администратору. После одобрения она появится на сайте.')
    }
  }

  if (loading) return <CabinetLoading />

  // У специалиста кабинет разбит на вкладки; у клиента и рекламщика всё на одной странице
  const isSpec = profile.role === 'specialist'
  const show = (t: SpecialistTab) => !isSpec || tab === t

  // Короткая сводка наверху: что ждёт действий
  const today = new Date().toISOString().slice(0, 10)
  // Derive candidates from current request state, so an updated/cancelled request disappears immediately.
  const dealFrom = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const dealCandidates = requests.filter((r) =>
    r.client_id === userId && r.specialist_id !== userId && r.kind !== 'marketing' &&
    isDealCheckStatus(r.status) && r.event_date && r.event_date < today && r.event_date >= dealFrom
  )
  const summary = isSpec
    ? [
        {
          n: requests.filter((r) => r.specialist_id === userId && (r.status || 'new') === 'new').length,
          text: (n: number) => `${n} ${plural(n, 'новая заявка', 'новые заявки', 'новых заявок')}`,
          tone: 'amber',
        },
        {
          n: requests.filter((r) => r.client_id === userId && r.specialist_id !== userId && r.status === 'review').length,
          text: (n: number) => `${n} ${plural(n, 'предложение ждёт', 'предложения ждут', 'предложений ждут')} вашего ответа`,
          tone: 'amber',
        },
        {
          n: requests.filter((r) => r.specialist_id === userId && r.status === 'review').length,
          text: (n: number) => `${n} ждёт ответа клиента`,
          tone: 'sky',
        },
        {
          n: requests.filter((r) => r.specialist_id === userId && agreements[r.id] && !agreements[r.id].clientSigned).length,
          text: (n: number) => `${n} ${plural(n, 'соглашение ждёт', 'соглашения ждут', 'соглашений ждут')} подписи`,
          tone: 'sky',
        },
        {
          n: requests.filter(
            (r) =>
              r.specialist_id === userId &&
              ['accepted', 'awaiting_payment', 'paid'].includes(r.status) &&
              r.event_date &&
              r.event_date < today
          ).length,
          text: (n: number) => `${n} ${plural(n, 'заказ прошёл', 'заказа прошли', 'заказов прошли')}: отметьте «Выполнена»`,
          tone: 'emerald',
        },
      ].filter((x) => x.n > 0)
    : []

  return (
    <main className="min-h-screen bg-[#0a0a0a] text-zinc-100 px-4 py-6 md:p-12">
      {cropSrc && (
        <AvatarCropper imageSrc={cropSrc} onCancel={closeCropper} onConfirm={handleAvatarCropped} />
      )}
      <div className={`max-w-4xl mx-auto ${isSpec ? 'space-y-6 md:space-y-8' : 'space-y-12'}`}>
        <div className="flex items-center justify-between border-b border-zinc-800 pb-6 gap-4 flex-wrap">
          <div>
            {isSpec && (
              <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-1">Кабинет специалиста</div>
            )}
            <h1 className="text-2xl font-light tracking-wide text-amber-100">
              {isSpec
                ? TAB_INFO[tab].title
                : profile.role === 'marketer'
                  ? 'Кабинет: реклама и продвижение'
                  : profile.role === 'restaurant' ? 'Кабинет ресторана' : 'Личный кабинет клиента'}
            </h1>
            <p className={`text-xs text-zinc-500 mt-1 ${isSpec ? '' : 'uppercase tracking-widest'}`}>
              {isSpec
                ? TAB_INFO[tab].hint
                : profile.role === 'marketer'
                  ? 'Анкета, пакеты и заявки от специалистов'
                  : 'Ваши заявки, статусы заказов и чаты с исполнителями'}
            </p>
            {profile.role === 'restaurant' && <Link className="inline-block mt-3 rounded-xl bg-amber-400 px-4 py-2 text-black" href="/dashboard/restaurant">Страница ресторана и рассылки</Link>}
            {profile.role === 'client' && (
              <p className="text-xs text-zinc-500 mt-2">
                Вы специалист и хотите разместить анкету?{' '}
                <a
                  href="https://wa.me/34641551245?text=Здравствуйте!%20Я%20специалист,%20но%20зарегистрировался%20как%20клиент%20на%20Azukita%20Pro.%20Переведите,%20пожалуйста,%20мой%20аккаунт%20в%20специалисты."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-300 hover:text-amber-200 underline"
                >
                  Напишите администратору
                </a>
                , и мы переведём аккаунт в специалисты.
              </p>
            )}
          </div>
        </div>

        {isSpec && tab === 'overview' && (
          <section className="space-y-5">
            <h2 className="text-xl text-amber-100">Здравствуйте{profile.full_name?.trim() ? ', ' + profile.full_name.trim().split(' ')[0] : ''}!</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { title: 'Новые заявки', value: requests.filter(r => r.specialist_id === userId && (r.status || 'new') === 'new').length, href: '/dashboard?tab=requests' },
                { title: 'Активные заказы', value: requests.filter(r => r.specialist_id === userId && ['accepted', 'awaiting_payment', 'paid'].includes(r.status)).length, href: '/dashboard?tab=requests' },
                { title: 'Мои пакеты', value: services.length, href: '/dashboard?tab=packages' },
                { title: 'Всего заявок', value: requests.filter(r => r.specialist_id === userId).length, href: '/dashboard/crm' },
              ].map(item => (
                <Link key={item.title} href={item.href} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 md:p-6 hover:border-amber-500/50 transition">
                  <div className="text-3xl font-semibold text-amber-300">{item.value}</div>
                  <div className="mt-1 text-sm text-zinc-400">{item.title}</div>
                </Link>
              ))}
            </div>
            <div className="rounded-2xl border border-zinc-800 p-5 space-y-3">
              <h2 className="text-sm font-medium text-amber-100">Быстрые действия</h2>
              {[
                { href: '/tenders?view=feed', label: 'Посмотреть тендеры' },
                { href: '/dashboard/crm', label: 'Клиенты и календарь' },
                { href: '/dashboard?tab=profile', label: 'Редактировать анкету' },
                { href: '/dashboard?tab=clients', label: 'Пригласить своего клиента' },
              ].map(item => <Link key={item.href} href={item.href} className="flex justify-between gap-3 rounded-xl bg-zinc-900 px-4 py-3 text-sm hover:text-amber-300">{item.label}<span aria-hidden="true">→</span></Link>)}
            </div>
            <ModerationBanner moderation={moderation} />
          </section>
        )}

        {/* Сводка: что ждёт ваших действий */}
        {isSpec && (
          <Link
            href="/dashboard?tab=requests"
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 hover:border-amber-500/40 transition"
          >
            {summary.length === 0 ? (
              <span className="text-sm text-zinc-400"><Icon name="check" className="az-ii" /> Новых заявок нет, всё отвечено</span>
            ) : (
              summary.map((x, i) => (
                <span
                  key={i}
                  className={`text-xs px-3 py-1.5 rounded-full border ${
                    x.tone === 'amber'
                      ? 'bg-amber-500/15 text-amber-200 border-amber-500/30'
                      : x.tone === 'emerald'
                        ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                        : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                  }`}
                >
                  {x.text(x.n)}
                </span>
              ))
            )}
            {tab !== 'requests' && summary.length > 0 && (
              <span className="ml-auto text-xs text-amber-300">Открыть заявки →</span>
            )}
          </Link>
        )}

        {/* Специалист: Telegram не настроен на этом сайте — говорим об этом, а не прячем блок */}
        {isSpec && isAdmin && tab === 'settings' && telegramChecked && !telegram.available && (
          <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 space-y-2">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Уведомления в Telegram</h2>
            <p className="text-sm text-zinc-400">
              Видно только администратору: на этой версии сайта не задан TELEGRAM_BOT_TOKEN, поэтому блок у специалистов скрыт.
            </p>
          </section>
        )}

        {/* Уведомления о новых сообщениях в Telegram */}
        {show('settings') && telegram.available && (
          <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-6 md:p-8 backdrop-blur-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">
                Уведомления в Telegram
              </h2>
              <p className="text-sm text-zinc-400">
                {telegram.linked
                  ? 'Подключено. Когда вам напишут на сайте, придёт уведомление в Telegram. Текст сообщения не пересылается.'
                  : telegramWaiting
                    ? 'Нажмите «Старт» в открывшемся чате с ботом. Эта страница сама увидит подключение.'
                    : 'Получайте уведомление в Telegram, когда вам приходит новое сообщение на сайте.'}
              </p>
            </div>
            {telegram.linked ? (
              <button
                type="button"
                onClick={handleDisconnectTelegram}
                disabled={telegramBusy}
                className="shrink-0 px-5 py-2.5 bg-zinc-900 border border-zinc-700 hover:border-zinc-500 rounded-full text-xs uppercase tracking-wider text-zinc-300 transition disabled:opacity-50"
              >
                Отключить
              </button>
            ) : (
              <button
                type="button"
                onClick={handleConnectTelegram}
                disabled={telegramBusy}
                className="shrink-0 px-5 py-2.5 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 rounded-full text-xs uppercase tracking-wider text-sky-300 transition disabled:opacity-50"
              >
                {telegramBusy ? 'Секунду…' : 'Подключить Telegram'}
              </button>
            )}
          </section>
        )}

        {/* Рекламщик: своя анкета и пакеты */}
        {profile.role === 'marketer' && userId && <MarketerCabinet userId={userId} />}

        {userId && show('profile') && (profile.role === 'client' || isSpec) && <ProfileContacts userId={userId} specialist={isSpec} />}
        {/* Форма профиля и пакеты отображаются ТОЛЬКО для специалистов */}
        {profile.role === 'specialist' && (
          <>
            {show('profile') && <ModerationBanner moderation={moderation} />}
            {show('profile') && (
            <form
              onSubmit={handleSave}
              className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-8"
            >
              <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">
                Настройки анкеты
              </h2>

              <div className="space-y-4">
                <label className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                  Главное фото профиля (Аватар)
                </label>
                <div className="flex items-center gap-6">
                  {profile.avatar_url ? (
                    <img
                      src={profile.avatar_url}
                      alt="Аватар"
                      className="w-20 h-20 rounded-full object-cover border-2 border-amber-500/50 shadow-md"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full bg-zinc-800 flex items-center justify-center text-[10px] text-zinc-500 border border-zinc-700">
                      Нет фото
                    </div>
                  )}
                  <label className="cursor-pointer px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs uppercase tracking-wider rounded-xl transition border border-zinc-700 shadow-md">
                    {uploading ? 'Загрузка...' : 'Загрузить главное фото'}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                    Ваше Имя / Название проекта
                  </label>
                  <input
                    type="text"
                    value={profile.full_name}
                    onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                    placeholder="например, Ведущий Алексей"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none transition"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                    Категория специалиста
                  </label>
                  <p className="text-[11px] text-zinc-500">Можно выбрать несколько</p>
                  <div className="flex flex-wrap gap-2">
                    {SPECIALIST_CATEGORIES.map((c) => {
                      const selected = parseCategories(profile.category)
                      const isOn = selected.includes(c.value)
                      return (
                        <button
                          type="button"
                          key={c.value}
                          onClick={() => {
                            const next = isOn
                              ? selected.filter((v) => v !== c.value)
                              : [...selected, c.value]
                            setProfile({ ...profile, category: joinCategories(next) })
                          }}
                          className={`px-4 py-2 text-xs rounded-full border transition ${
                            isOn
                              ? 'bg-amber-500 text-zinc-950 border-amber-500'
                              : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500'
                          }`}
                        >
                          {c.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                  Стоимость услуг / Цена
                </label>
                <input
                  type="text"
                  value={profile.price}
                  onChange={(e) => setProfile({ ...profile, price: e.target.value })}
                  placeholder="например, от 300€"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none transition"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                  Описание услуг и программы
                </label>
                <textarea
                  rows={4}
                  value={profile.description}
                  onChange={(e) => setProfile({ ...profile, description: e.target.value })}
                  placeholder="Расскажите о вашем опыте..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none transition resize-none"
                />
              </div>

              {/* Галерея */}
              <div className="space-y-4">
                <label className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                  Фотогалерея / Портфолио с мероприятий
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {profile.portfolio_images.map((imgUrl, idx) => (
                    <div
                      key={idx}
                      className="relative group rounded-2xl overflow-hidden border border-zinc-800 aspect-square bg-zinc-950"
                    >
                      <img src={imgUrl} alt="Портфолио" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePortfolioImage(idx)}
                        className="absolute top-2 right-2 bg-red-600/80 hover:bg-red-600 text-white w-9 h-9 md:w-7 md:h-7 rounded-full flex items-center justify-center text-xs transition md:opacity-0 md:group-hover:opacity-100"
                        title="Удалить фото"
                      >
                        <Icon name="x" className="az-ii" />
                      </button>
                    </div>
                  ))}
                  <label
                    className={`border-2 border-dashed border-zinc-800 hover:border-amber-500/50 rounded-2xl aspect-square flex flex-col items-center justify-center transition bg-zinc-950/50 ${
                      portfolioProgress ? 'cursor-wait opacity-70' : 'cursor-pointer'
                    }`}
                  >
                    <span className="text-2xl text-zinc-500 mb-1">{portfolioProgress ? '…' : '+'}</span>
                    <span className="text-[10px] uppercase tracking-wider text-zinc-500 text-center px-2">
                      {portfolioProgress
                        ? `Загрузка ${portfolioProgress.done + 1} из ${portfolioProgress.total}`
                        : 'Добавить фото'}
                    </span>
                    {!portfolioProgress && (
                      <span className="text-[9px] text-zinc-600 mt-1">можно несколько</span>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={!!portfolioProgress}
                      onChange={handlePortfolioUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-8 py-3.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-full transition shadow-lg"
                >
                  {saving ? 'Сохранение...' : 'Сохранить изменения'}
                </button>
              </div>
            </form>
            )}

            {/* Управление пакетами услуг */}
            {show('packages') && (
            <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-zinc-800 pb-4 gap-4">
                <div>
                  <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">
                    Мои пакеты · {services.length}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Добавляйте несколько вариантов тарифов — они появятся на вашей странице после проверки администратором. Не указывайте в описании ссылки, ники и телефоны.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewServiceOpen((v) => !v)}
                  className="shrink-0 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full transition"
                >
                  {newServiceOpen ? 'Скрыть' : '+ Новый пакет'}
                </button>
              </div>

              {(newServiceOpen || services.length === 0) && (
              <form onSubmit={handleCreateService} className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl border border-amber-500/30 bg-zinc-950/60 p-4">
                <input
                  type="text"
                  required
                  value={newService.title}
                  onChange={(e) => setNewService({ ...newService, title: e.target.value })}
                  placeholder="Название пакета"
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                />
                <input
                  type="text"
                  value={newService.price_label}
                  onChange={(e) => setNewService({ ...newService, price_label: e.target.value })}
                  placeholder="Цена (например, от 600 €)"
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                />
                <input
                  type="text"
                  value={newService.city}
                  onChange={(e) => setNewService({ ...newService, city: e.target.value })}
                  placeholder="Город / регион"
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                />
                <textarea
                  rows={2}
                  value={newService.description}
                  onChange={(e) => setNewService({ ...newService, description: e.target.value })}
                  placeholder="Что входит в пакет..."
                  className="md:col-span-2 bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none resize-none"
                />
                <button
                  type="submit"
                  disabled={creatingService}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-xl transition shadow-md"
                >
                  {creatingService ? 'Добавление...' : '+ Добавить пакет'}
                </button>
              </form>
              )}

              {services.length > 0 && (
                <div className="space-y-2">
                  {services.map((srv) =>
                    editingServiceId === srv.id ? (
                    <form
                      key={srv.id}
                      onSubmit={handleSaveService}
                      className="bg-zinc-950 border border-amber-500/40 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
                    >
                      <input
                        type="text"
                        required
                        value={editService.title}
                        onChange={(e) => setEditService({ ...editService, title: e.target.value })}
                        placeholder="Название пакета"
                        className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                      />
                      <input
                        type="text"
                        value={editService.price_label}
                        onChange={(e) => setEditService({ ...editService, price_label: e.target.value })}
                        placeholder="Цена (например, от 600 €)"
                        className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                      />
                      <input
                        type="text"
                        value={editService.city}
                        onChange={(e) => setEditService({ ...editService, city: e.target.value })}
                        placeholder="Город / регион"
                        className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                      />
                      <textarea
                        rows={8}
                        value={editService.description}
                        onChange={(e) => setEditService({ ...editService, description: e.target.value })}
                        placeholder="Что входит в пакет..."
                        className="md:col-span-3 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none resize-y"
                      />
                      <p className="md:col-span-3 text-xs text-zinc-500">
                        После сохранения пакет снова уйдёт на проверку администратору.
                      </p>
                      <div className="md:col-span-3 flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={cancelEditService}
                          disabled={savingService}
                          className="px-4 py-2.5 md:px-3 md:py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs rounded-xl transition"
                        >
                          Отмена
                        </button>
                        <button
                          type="submit"
                          disabled={savingService}
                          className="px-4 py-2.5 md:px-4 md:py-1.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs rounded-xl transition"
                        >
                          {savingService ? 'Сохранение...' : 'Сохранить'}
                        </button>
                      </div>
                    </form>
                    ) : (
                    <div
                      key={srv.id}
                      className={`bg-zinc-950 border rounded-2xl transition ${
                        openServiceId === srv.id ? 'border-amber-500/40' : 'border-zinc-800/80 hover:border-zinc-700'
                      }`}
                    >
                      {/* Строка пакета: название, цена, статус. Клик открывает описание */}
                      <button
                        type="button"
                        onClick={() => setOpenServiceId(openServiceId === srv.id ? null : srv.id)}
                        aria-expanded={openServiceId === srv.id}
                        className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
                      >
                        <span className="flex-1 min-w-0 font-medium text-amber-100 line-clamp-2">{srv.title}</span>
                        <span className="shrink-0 text-xs font-mono text-emerald-400 whitespace-nowrap">
                          {srv.price_label || 'По запросу'}
                        </span>
                        {srv.moderation_status === 'pending' ? (
                          <span className="shrink-0 text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border bg-amber-500/10 text-amber-400 border-amber-500/30">
                            На проверке
                          </span>
                        ) : srv.moderation_status === 'rejected' ? (
                          <span className="shrink-0 text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border bg-red-500/10 text-red-400 border-red-500/30">
                            Отклонён
                          </span>
                        ) : (
                          <span
                            className={`shrink-0 text-[9px] uppercase tracking-widest px-2 py-0.5 rounded border ${
                              srv.is_active
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                : 'bg-zinc-800 text-zinc-500 border-zinc-700'
                            }`}
                          >
                            {srv.is_active ? 'Активен' : 'Скрыт'}
                          </span>
                        )}
                        <span
                          className={`shrink-0 text-zinc-500 transition-transform ${openServiceId === srv.id ? 'rotate-180' : ''}`}
                          aria-hidden
                        >
                          ▾
                        </span>
                      </button>

                      {openServiceId === srv.id && (
                        <div className="px-4 pb-4 space-y-3 border-t border-zinc-800/80 pt-3">
                          <div className="flex flex-wrap gap-2 text-[10px] uppercase tracking-wider text-zinc-500">
                            {srv.city && <span><Icon name="pin" className="az-ii" /> {srv.city}</span>}
                            {(srv.moderation_status === 'pending' || srv.moderation_status === 'rejected') && (
                              <span>{srv.is_active ? 'Включён' : 'Скрыт'}</span>
                            )}
                          </div>
                          {srv.moderation_status === 'rejected' && srv.moderation_note && (
                            <p className="text-xs text-red-400">Причина: {srv.moderation_note}</p>
                          )}
                          {srv.description ? (
                            <p className="text-sm text-zinc-300 whitespace-pre-line leading-relaxed">{srv.description}</p>
                          ) : (
                            <p className="text-xs text-zinc-500">Описания пока нет.</p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => startEditService(srv)}
                              className="px-4 py-2.5 md:px-3 md:py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs rounded-xl transition"
                            >
                              Редактировать
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleServiceActive(srv)}
                              className="px-4 py-2.5 md:px-3 md:py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs rounded-xl transition"
                            >
                              {srv.is_active ? 'Скрыть' : 'Включить'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteService(srv.id)}
                              className="px-4 py-2.5 md:px-3 md:py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs rounded-xl transition"
                            >
                              Удалить
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                    )
                  )}
                </div>
              )}
            </section>
            )}
          </>
        )}

        {/* Клиенты и CRM: история заказов — отдельной страницей */}
        {isSpec && tab === 'clients' && (
          <Link
            href="/dashboard/crm"
            className="flex items-center gap-4 rounded-3xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 to-transparent p-5 md:p-6 hover:border-amber-400/60 transition"
          >
            <span className="text-3xl"><Icon name="list" className="az-ii" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-amber-100 font-medium">CRM: все клиенты и история заказов</span>
              <span className="block text-xs text-zinc-400 mt-0.5">
                Кто заказывал, на какие даты, суммы сделок и заметки по каждому клиенту
              </span>
            </span>
            <span className="text-amber-300 text-xl">→</span>
          </Link>
        )}

        {/* Реферальная ссылка: свои клиенты без комиссии */}
        {isSpec && show('clients') && userId && <ReferralCard specialistId={userId} />}

        {/* Программа лояльности */}
        {loyaltyReady && isSpec && show('clients') && (
          <LoyaltySettings
            program={myLoyalty}
            entries={loyaltyEntries.filter((e) => e.specialist_id === userId)}
            clientNames={Object.fromEntries(
              requests
                .filter((r) => r.specialist_id === userId && r.client_id)
                .map((r) => [r.client_id as string, r.client_name])
            )}
            onSave={handleSaveLoyalty}
          />
        )}
        {loyaltyReady &&
          show('requests') &&
          (profile.role === 'client' || loyaltyEntries.some((e) => e.client_id === userId)) && (
            <MyPoints
              entries={loyaltyEntries.filter((e) => e.client_id === userId)}
              specialistNames={specialistNames}
              programs={loyaltyPrograms}
              telegramHint={telegram.available}
            />
          )}

        {/* После мероприятия: клиент подтверждает сделку и оставляет отзыв */}
        {show('requests') && dealCandidates.length > 0 && (
          <DealCheck
            requests={dealCandidates}
            specialistNames={specialistNames}
            clientName={profile.full_name?.trim() || ''}
          />
        )}

        {/* Секция заявок, статусов и чатов */}
        {show('requests') && (
        <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 backdrop-blur-sm space-y-6">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">
              {isSpec
                ? 'Все заявки'
                : profile.role === 'marketer'
                ? 'Заявки и чаты'
                : 'Мои заявки и переписка с исполнителями'}
            </h2>
            <span className="text-xs px-3 py-1 bg-amber-500/10 text-amber-400 rounded-full border border-amber-500/20">
              Всего: {requests.length}
            </span>
          </div>

          {requests.length === 0 ? (
            <div className="text-center py-10 text-zinc-500 text-xs uppercase tracking-widest">
              {profile.role === 'specialist' || profile.role === 'marketer'
                ? 'У вас пока нет входящих заявок'
                : 'Вы еще не отправляли заявки специалистам'}
            </div>
          ) : (
            <div className="space-y-4">
              {requests.map((req) => {
                const statusLabel = requestStatusLabel(req.status)
                const isOpen = OPEN_STATUSES.includes(req.status || 'new')
                const isClosed = CLOSED_STATUSES.includes(req.status)
                const isCompleted = req.status === 'completed'
                // В этой заявке я исполнитель (входящая) или заказчик (отправил сам)
                const iAmSpecialist = req.specialist_id === userId

                return (
                  <div
                    key={req.id}
                    className="bg-zinc-950 border border-zinc-800/80 rounded-2xl p-5 flex flex-col gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap">
                          <span className="font-medium text-amber-100 text-base">
                            {iAmSpecialist
                              ? req.client_name
                              : specialistNames[req.specialist_id] || `Заявка #${req.id.slice(0, 6)}`}
                          </span>
                          {profile.role === 'specialist' && (
                            <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
                              {iAmSpecialist ? 'Входящая' : 'Моя заявка'}
                            </span>
                          )}
                          {iAmSpecialist && req.client_id && ownClients.has(req.client_id) && (
                            <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                              <Icon name="friends" className="az-ii" /> Ваш клиент · без комиссии
                            </span>
                          )}
                          {req.kind === 'marketing' && (
                            <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-fuchsia-500/10 text-fuchsia-300 border border-fuchsia-500/20">
                              <Icon name="megaphone" className="az-ii" /> Продвижение
                            </span>
                          )}
                          {req.message?.startsWith('[Под ключ]') && (
                            <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40">
                              🔑 Под ключ
                            </span>
                          )}
                          <span className="text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                            {statusLabel}
                          </span>
                          {(req.offered_price || req.budget) && (
                            <span className="text-xs font-mono text-emerald-400">
- {req.offered_price || req.budget}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-zinc-400">
                          {req.kind === 'marketing' ? 'Желаемая дата:' : 'Дата события:'}{' '}
                          <span className="text-zinc-200 font-mono">{req.event_date || 'не указана'}</span>
                        </div>
                        {iAmSpecialist && !req.client_id && req.client_phone && (
                          <div className="text-xs text-emerald-400 font-mono">
                            Контакт гостя: {req.client_phone}
                          </div>
                        )}
                        {req.message && (
                          <p className="text-xs text-zinc-400 italic pt-1">«{req.message}»</p>
                        )}
                      </div>

                      {/* Чат — главная кнопка заявки, сразу справа от имени */}
                      <button
                        type="button"
                        onClick={() => setActiveChatRequest(req)}
                        className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-full transition shadow-md shadow-amber-500/10"
                      >
                        <span className="text-base leading-none"><IconText text={req.client_id ? '💬' : '📞'} /></span>
                        <span>{req.client_id ? 'Чат' : 'Контакт'}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 empty:hidden">
                        {!iAmSpecialist && (isOpen || req.status === 'accepted') && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('Отменить заявку? Специалист получит уведомление.'))
                                handleUpdateRequestStatus(req.id, 'cancelled')
                            }}
                            className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-red-400 border border-red-500/20 text-xs uppercase tracking-wider rounded-xl transition"
                          >
                            Отменить заявку
                          </button>
                        )}

                        {!iAmSpecialist && isCompleted && (
                          <button
                            type="button"
                            onClick={() =>
                              setReviewForRequestId(
                                reviewForRequestId === req.id ? null : req.id
                              )
                            }
                            className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-500/30 text-xs uppercase tracking-wider rounded-xl transition"
                          >
                            ★ Оставить отзыв
                          </button>
                        )}

                        {/* Комната праздника: общий кабинет с договорённостями и сроками */}
                        {roomByRequest[req.id] ? (
                          <Link
                            href={`/rooms/${roomByRequest[req.id]}`}
                            className="px-4 py-2.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs uppercase tracking-wider rounded-xl transition"
                          >
                            <Icon name="list" className="az-ii" /> Комната праздника
                          </Link>
                        ) : (
                          iAmSpecialist &&
                          req.client_id &&
                          ['accepted', 'awaiting_payment', 'paid'].includes(req.status) && (
                            <Link
                              href={`/rooms?request=${req.id}`}
                              className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border border-emerald-500/30 text-xs uppercase tracking-wider rounded-xl transition"
                            >
                              <Icon name="list" className="az-ii" /> Открыть комнату праздника
                            </Link>
                          )
                        )}

                        {/* Соглашение: специалист отправляет (если включил), клиент подписывает */}
                        {agreements[req.id] ? (
                          <Link
                            href={`/dashboard/agreement/${req.id}`}
                            className={`px-4 py-2.5 border text-xs uppercase tracking-wider rounded-xl transition ${
                              agreements[req.id].clientSigned
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20'
                                : !iAmSpecialist
                                  ? 'bg-amber-500 text-zinc-950 font-bold border-amber-500 hover:bg-amber-400'
                                  : 'bg-zinc-900 text-amber-300 border-amber-500/30 hover:bg-zinc-800'
                            }`}
                          >
                            <Icon name="pen" className="az-ii" />{' '}
                            {agreements[req.id].clientSigned
                              ? 'Соглашение подписано'
                              : iAmSpecialist
                                ? 'Ждёт подписи клиента'
                                : 'Подписать соглашение'}
                          </Link>
                        ) : (
                          iAmSpecialist &&
                          agreementOn &&
                          req.client_id &&
                          ['accepted', 'awaiting_payment', 'paid'].includes(req.status) && (
                            <Link
                              href={`/dashboard/agreement/${req.id}`}
                              className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-500/30 text-xs uppercase tracking-wider rounded-xl transition"
                            >
                              <Icon name="pen" className="az-ii" /> Отправить соглашение
                            </Link>
                          )
                        )}
                      </div>

                    {/* Предложение специалиста: клиент соглашается или отказывается */}
                    {req.status === 'review' && (req.proposed_date || req.proposed_price) && (
                      <div className="border-t border-zinc-800/80 pt-3 space-y-2">
                        <div className="text-xs text-sky-300">
                          {iAmSpecialist ? 'Вы предложили клиенту:' : 'Специалист предлагает другие условия:'}
                        </div>
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-300">
                          {req.proposed_date && (
                            <span>
                              Дата: <span className="font-mono text-zinc-100">{req.proposed_date}</span>
                            </span>
                          )}
                          {req.proposed_price && (
                            <span>
                              Цена: <span className="font-mono text-emerald-400">{req.proposed_price}</span>
                            </span>
                          )}
                        </div>
                        {req.proposal_note && <p className="text-xs text-zinc-400 italic">«{req.proposal_note}»</p>}
                        {iAmSpecialist ? (
                          <p className="text-[11px] text-zinc-500">Ждём ответа клиента.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => answerProposal(req, true)}
                              className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30"
                            >
                              Согласиться
                            </button>
                            <button
                              type="button"
                              onClick={() => answerProposal(req, false)}
                              className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20"
                            >
                              Отказаться
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {req.status === 'rejected' && req.reject_reason && (
                      <div className="border-t border-zinc-800/80 pt-3 text-xs text-zinc-400">
                        Причина отказа: <span className="text-zinc-200">{req.reject_reason}</span>
                      </div>
                    )}

                    {iAmSpecialist && (
                      <div className="border-t border-zinc-800/80 pt-3 space-y-3">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                          {isOpen ? (
                            <input
                              type="text"
                              value={offeredPrices[req.id] || ''}
                              onChange={(e) =>
                                setOfferedPrices((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              placeholder="Ваша цена"
                              className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none w-full sm:max-w-xs"
                            />
                          ) : (
                            <span className="text-xs text-zinc-500">
                              {isCompleted && req.deal_amount ? `Сумма сделки: ${req.deal_amount}` : ''}
                            </span>
                          )}

                          <div className="flex flex-wrap gap-2">
                            {isOpen && req.status !== 'review' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateRequestStatus(req.id, 'accepted')}
                                  className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30"
                                >
                                  Принять
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRequestAction(req, 'propose')}
                                  className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/30"
                                >
                                  Предложить другую дату или цену
                                </button>
                              </>
                            )}
                            {isOpen && (
                              <button
                                type="button"
                                onClick={() => openRequestAction(req, 'reject')}
                                className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20"
                              >
                                Отклонить
                              </button>
                            )}
                            {!isOpen && !isClosed && !isCompleted && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openRequestAction(req, 'complete')}
                                  className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-blue-500/15 hover:bg-blue-500/25 text-blue-300 border-blue-500/30"
                                >
                                  Выполнена
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm('Отменить заявку? Клиент получит уведомление.'))
                                      handleUpdateRequestStatus(req.id, 'cancelled')
                                  }}
                                  className="px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border bg-red-500/10 hover:bg-red-500/20 text-red-400 border-red-500/20"
                                >
                                  Отменить
                                </button>
                              </>
                            )}
                            {(isClosed || isCompleted) && (
                              <span className="text-xs text-zinc-500 py-1.5">Заявка закрыта</span>
                            )}
                          </div>
                        </div>

                        {requestAction?.id === req.id && (
                          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-3">
                            {requestAction.kind === 'reject' && (
                              <>
                                <div className="text-xs text-zinc-400">Почему не можете взять заказ?</div>
                                <div className="flex flex-wrap gap-2">
                                  {REJECT_REASONS.map((r) => (
                                    <button
                                      key={r}
                                      type="button"
                                      onClick={() => setActionReason(r)}
                                      className={`px-4 py-2.5 md:px-3 md:py-1.5 text-xs rounded-xl transition border ${
                                        actionReason === r
                                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                          : 'bg-zinc-950 text-zinc-400 border-zinc-800'
                                      }`}
                                    >
                                      {r}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  value={actionText}
                                  onChange={(e) => setActionText(e.target.value)}
                                  placeholder={actionReason === 'Другое' ? 'Напишите причину' : 'Комментарий (необязательно)'}
                                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                                />
                              </>
                            )}
                            {requestAction.kind === 'propose' && (
                              <>
                                <div className="text-xs text-zinc-400">
                                  Предложите клиенту другую дату и/или цену. Он сможет согласиться или отказаться.
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                  <label className="text-xs text-zinc-500 space-y-1">
                                    <span>Дата</span>
                                    <input
                                      type="date"
                                      value={actionDate}
                                      onChange={(e) => setActionDate(e.target.value)}
                                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200"
                                    />
                                  </label>
                                  <label className="text-xs text-zinc-500 space-y-1">
                                    <span>Цена</span>
                                    <input
                                      type="text"
                                      value={actionPrice}
                                      onChange={(e) => setActionPrice(e.target.value)}
                                      placeholder="например 1500"
                                      className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                                    />
                                  </label>
                                </div>
                                <input
                                  type="text"
                                  value={actionText}
                                  onChange={(e) => setActionText(e.target.value)}
                                  placeholder="Комментарий для клиента (необязательно)"
                                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                                />
                              </>
                            )}
                            {requestAction.kind === 'complete' && (
                              <>
                                <div className="text-xs text-zinc-400">
                                  Укажите итоговую сумму, которую заплатил клиент.
                                </div>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={actionPrice}
                                  onChange={(e) => setActionPrice(e.target.value)}
                                  placeholder="Сумма сделки, например 1500"
                                  className="w-full sm:max-w-xs bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                                />
                              </>
                            )}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={submitRequestAction}
                                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl transition disabled:opacity-60"
                              >
                                {actionBusy
                                  ? 'Сохранение…'
                                  : requestAction.kind === 'reject'
                                    ? 'Отклонить заявку'
                                    : requestAction.kind === 'propose'
                                      ? 'Отправить предложение'
                                      : 'Отметить выполненной'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setRequestAction(null)}
                                className="px-4 py-2 text-zinc-400 hover:text-zinc-200 text-xs"
                              >
                                Отмена
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {loyaltyReady && (
                      <RequestPoints
                        req={req}
                        iAmSpecialist={iAmSpecialist}
                        available={
                          Math.round(
                            (loyaltyEntries
                              .filter((e) => e.client_id === userId && e.specialist_id === req.specialist_id)
                              .reduce((s, e) => s + Number(e.points || 0), 0) +
                              Number(req.loyalty_discount || 0)) *
                              100
                          ) / 100
                        }
                        onApply={(points) => handleApplyPoints(req, points)}
                      />
                    )}

                    {reviewForRequestId === req.id && (
                      <form
                        onSubmit={(e) => handleSubmitReview(e, req)}
                        className="border-t border-zinc-800/80 pt-4 space-y-3"
                      >
                        <div className="flex items-center gap-3">
                          <label className="text-xs text-zinc-400">Оценка:</label>
                          <select
                            value={reviewRating}
                            onChange={(e) => setReviewRating(Number(e.target.value))}
                            className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-xs text-amber-300"
                          >
                            <option value={5}>★★★★★ (5)</option>
                            <option value={4}>★★★★☆ (4)</option>
                            <option value={3}>★★★☆☆ (3)</option>
                            <option value={2}>★★☆☆☆ (2)</option>
                            <option value={1}>★☆☆☆☆ (1)</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Поделитесь впечатлением о работе специалиста..."
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-zinc-200 focus:border-amber-500 outline-none"
                        />
                        <button
                          type="submit"
                          disabled={submittingReview}
                          className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs uppercase tracking-wider rounded-xl transition"
                        >
                          {submittingReview ? 'Отправка...' : 'Опубликовать отзыв'}
                        </button>
                      </form>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
        )}

        {/* Настройки: соглашение с клиентом и пароль */}
        {isSpec && tab === 'settings' && userId && <AgreementSettings specialistId={userId} />}
        {isSpec && tab === 'settings' && (
          <section className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-5 md:p-8 space-y-4">
            <h2 className="text-sm uppercase tracking-[0.2em] text-amber-400 font-medium">Пароль</h2>
            {passwordDone ? (
              <p className="text-sm text-emerald-300"><Icon name="check" className="az-ii" /> Пароль изменён. В следующий раз входите с новым паролем.</p>
            ) : (
              <form onSubmit={handleChangePassword} className="flex flex-col sm:flex-row gap-3 sm:items-center">
                <div className="flex-1">
                  <PasswordInput
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Новый пароль, от 6 символов"
                    autoComplete="new-password"
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-zinc-100 focus:border-amber-500 outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={passwordBusy || !newPassword}
                  className="shrink-0 px-6 py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-xs uppercase tracking-widest rounded-xl transition"
                >
                  {passwordBusy ? 'Сохранение…' : 'Сменить пароль'}
                </button>
              </form>
            )}
          </section>
        )}
      </div>

      {/* Окно чата */}
      {activeChatRequest && userId && (
        <ChatWindow
          request={activeChatRequest}
          userId={userId}
          me={{ name: profile.full_name || 'Я', avatar: profile.avatar_url || null }}
          fallbackName={
            activeChatRequest.specialist_id === userId
              ? activeChatRequest.client_name || 'Клиент'
              : specialistNames[activeChatRequest.specialist_id] || 'Специалист'
          }
          onClose={() => setActiveChatRequest(null)}
        />
      )}
    </main>
  )
}
function ModerationBanner({
  moderation,
}: {
  moderation: { status: string; note: string | null; hasPendingChanges: boolean }
}) {
  const { status, note, hasPendingChanges } = moderation
  let tone = 'border-amber-500/30 bg-amber-500/10 text-amber-200'
  let title = ''
  let text = ''

  if (status === 'draft') {
    title = 'Заполните анкету'
    text = 'Заполните анкету и нажмите «Сохранить». Она уйдёт на проверку администратору и появится на сайте после одобрения.'
  } else if (status === 'pending') {
    title = 'Анкета на проверке'
    text = 'Администратор проверяет вашу анкету. Пока её не видно на сайте. Обычно это занимает немного времени.'
  } else if (status === 'rejected') {
    tone = 'border-red-500/30 bg-red-500/10 text-red-200'
    title = 'Анкета не прошла проверку'
    text = (note ? `Причина: ${note}. ` : '') + 'Исправьте анкету и сохраните её снова — она повторно уйдёт на проверку.'
  } else if (hasPendingChanges) {
    title = 'Изменения на проверке'
    text = 'Ваши последние изменения ждут одобрения администратора. Пока на сайте видна прежняя версия анкеты.'
  } else if (note) {
    tone = 'border-red-500/30 bg-red-500/10 text-red-200'
    title = 'Последние изменения не одобрены'
    text = `Причина: ${note}. На сайте осталась прежняя версия анкеты.`
  } else {
    return null
  }

  return (
    <section className={`border rounded-3xl p-6 space-y-1 ${tone}`}>
      <h2 className="text-sm uppercase tracking-[0.2em] font-medium">{title}</h2>
      <p className="text-sm opacity-90">{text}</p>
      <p className="text-xs opacity-70">
        В анкете нельзя оставлять ссылки, ники и номера телефонов — клиенты связываются с вами через сайт.
      </p>
    </section>
  )
}

function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10
  const m100 = n % 100
  if (m10 === 1 && m100 !== 11) return one
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few
  return many
}
