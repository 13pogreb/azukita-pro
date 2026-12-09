// Поведение фирменных блоков AZUKITA Wedding, перенесённое с оригинального сайта:
// слайдеры в карточках «Наших локаций» и раскрытие веера из 7 фото при прокрутке.
// Каждая функция возвращает очистку, чтобы при уходе со страницы не оставалось слушателей.

type Cleanup = () => void

export function initLocations(root: HTMLElement): Cleanup {
  const offs: Cleanup[] = []
  const on = <K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions
  ) => {
    el.addEventListener(type, fn, opts)
    offs.push(() => el.removeEventListener(type, fn, opts))
  }

  // Появление при прокрутке
  let io: IntersectionObserver | null = null
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            root.classList.add('is-revealed')
            io?.unobserve(root)
          }
        })
      },
      { threshold: 0.12 }
    )
    io.observe(root)
  } else {
    root.classList.add('is-revealed')
  }

  // Слайдеры фото внутри карточек
  root.querySelectorAll<HTMLElement>('.vb-locations__card').forEach((card) => {
    const slides = Array.from(card.querySelectorAll<HTMLElement>('.vb-locations__slide'))
    const dots = Array.from(card.querySelectorAll<HTMLElement>('.vb-locations__dot'))
    const prev = card.querySelector<HTMLElement>('.vb-locations__nav--prev')
    const next = card.querySelector<HTMLElement>('.vb-locations__nav--next')
    const counter = card.querySelector<HTMLElement>('.vb-locations__counter')
    if (!slides.length) return
    const total = slides.length
    let idx = 0
    if (counter) counter.textContent = '1 / ' + total

    const show = (i: number) => {
      if (i < 0) i = total - 1
      if (i >= total) i = 0
      idx = i
      slides.forEach((s, n) => s.classList.toggle('is-active', n === idx))
      dots.forEach((d, n) => d.classList.toggle('is-active', n === idx))
      if (counter) counter.textContent = idx + 1 + ' / ' + total
    }

    if (prev) on(prev, 'click', (e) => { e.preventDefault(); show(idx - 1) })
    if (next) on(next, 'click', (e) => { e.preventDefault(); show(idx + 1) })
    dots.forEach((dot) =>
      on(dot, 'click', () => {
        const n = parseInt(dot.getAttribute('data-slide') || '', 10)
        if (!isNaN(n)) show(n)
      })
    )
    on(card, 'keydown', (e) => {
      if (e.key === 'ArrowLeft') { show(idx - 1); e.preventDefault() }
      if (e.key === 'ArrowRight') { show(idx + 1); e.preventDefault() }
    })

    // Свайп на телефонах
    let startX = 0
    let startY = 0
    let isTouch = false
    on(card, 'touchstart', (e) => {
      if (!e.touches || !e.touches[0]) return
      isTouch = true
      startX = e.touches[0].clientX
      startY = e.touches[0].clientY
    }, { passive: true })
    on(card, 'touchend', (e) => {
      if (!isTouch) return
      isTouch = false
      const t = e.changedTouches && e.changedTouches[0]
      if (!t) return
      const dx = t.clientX - startX
      const dy = t.clientY - startY
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) show(idx + 1)
        else show(idx - 1)
      }
    })
  })

  return () => {
    io?.disconnect()
    offs.forEach((f) => f())
  }
}

/* ===================== Веер из 7 фото ===================== */

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeOutExpo = (t: number) => { t = clamp(t, 0, 1); return t === 1 ? 1 : 1 - Math.pow(2, -10 * t) }
const easeInOutSine = (t: number) => { t = clamp(t, 0, 1); return -(Math.cos(Math.PI * t) - 1) / 2 }
const easeOutCubic = (t: number) => { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3) }

const CONTENT_MT_DESK = 260
const CONTENT_MT_TAB = 220

const POOL = [
  { start: { x: -6, y: -8, rz: -10, s: 0.48 }, end: { x: -499, y: -87, rz: -6, s: 1 }, spinDir: +1, stagger: 0.0 },
  { start: { x: 5, y: -5, rz: 4, s: 0.48 }, end: { x: -283, y: -253, rz: -2, s: 1 }, spinDir: -1, stagger: 0.02 },
  { start: { x: -3, y: 8, rz: -3, s: 0.48 }, end: { x: 0, y: -310, rz: 0, s: 1 }, spinDir: +1, stagger: 0.038 },
  { start: { x: 4, y: 4, rz: 8, s: 0.48 }, end: { x: 283, y: -253, rz: 2, s: 1 }, spinDir: -1, stagger: 0.054 },
  { start: { x: -4, y: 10, rz: 12, s: 0.48 }, end: { x: 499, y: -87, rz: 6, s: 1 }, spinDir: +1, stagger: 0.07 },
  { start: { x: -5, y: 6, rz: -8, s: 0.48 }, end: { x: -328, y: 233, rz: -5, s: 1 }, spinDir: -1, stagger: 0.03 },
  { start: { x: 6, y: 8, rz: 9, s: 0.48 }, end: { x: 328, y: 233, rz: 5, s: 1 }, spinDir: +1, stagger: 0.045 },
]

const SNAP_THRESHOLD = 0.0015
const BOUNDARY_SNAP = 0.002
const SPREAD_THRESHOLD = 0.3

function buildFan(R: number, Ry: number, baseY: number) {
  return [-54, -36, -18, 0, 18, 36, 54].map((deg) => {
    const rad = (deg * Math.PI) / 180
    return { x: Math.sin(rad) * R, y: baseY - Math.cos(rad) * Ry, rz: deg * 0.45 }
  })
}
const MOB_FAN = buildFan(148, 72, 180)
const MOB_FAN_LAND = buildFan(110, 54, 130)

const isMobileLandscape = () =>
  window.innerWidth < 960 && window.innerHeight < 500 && window.innerWidth > window.innerHeight
const isMobile = () => window.innerWidth < 640 || isMobileLandscape()
const isTablet = () => !isMobile() && window.innerWidth >= 640 && window.innerWidth < 960
const getMobFan = () => (isMobileLandscape() ? MOB_FAN_LAND : MOB_FAN)
const getMobReserve = () => (isMobileLandscape() ? 240 : 310)

export function initFan(root: HTMLElement): Cleanup {
  const sticky = root.querySelector<HTMLElement>('.xk7-hero__sticky')
  const content = root.querySelector<HTMLElement>('.xk7-hero__content')
  const orbs = Array.from(root.querySelectorAll<HTMLElement>('.xk7-hero__bg-orb'))
  if (!sticky || !content) return () => {}

  const activeCards: { el: HTMLElement; rotator: HTMLElement; poolIdx: number }[] = []
  root.querySelectorAll<HTMLElement>('.xk7-hero__card').forEach((cardEl) => {
    let poolIdx = 0
    for (let n = 1; n <= 7; n++) {
      if (cardEl.classList.contains('xk7-hero__card--' + n)) { poolIdx = n - 1; break }
    }
    const rotator = cardEl.querySelector<HTMLElement>('.xk7-hero__rotator')
    if (rotator) activeCards.push({ el: cardEl, rotator, poolIdx })
  })
  if (!activeCards.length) return () => {}

  const reducedMotion = window.matchMedia('(prefers-reduced-motion:reduce)').matches
  let stageW = 0
  let stageH = 0
  let disposed = false
  const offs: Cleanup[] = []

  const measure = () => {
    const r = sticky.getBoundingClientRect()
    stageW = r.width
    stageH = r.height
  }
  const getContentMT = () => (isMobile() ? 0 : isTablet() ? CONTENT_MT_TAB : CONTENT_MT_DESK)
  const getEnd = (i: number) => {
    if (isMobile()) {
      const fan = getMobFan()
      return { x: fan[i].x, y: fan[i].y }
    }
    const s = Math.min(1, stageW / 1400)
    return { x: POOL[i].end.x * s, y: POOL[i].end.y * Math.min(1, stageH / 860) }
  }
  const getFanRz = (i: number) => (isMobile() ? getMobFan()[i].rz : POOL[i].end.rz)

  const applyMobileFan = () => {
    content.style.marginTop = '0px'
    content.style.zIndex = '10'
    const fan = getMobFan()
    activeCards.forEach((ac) => {
      const i = ac.poolIdx
      ac.el.style.transform =
        'translate3d(' + fan[i].x.toFixed(1) + 'px,' + fan[i].y.toFixed(1) + 'px,0)' +
        ' rotateZ(' + fan[i].rz.toFixed(1) + 'deg)' +
        ' scale(1)'
      ac.el.style.filter = 'drop-shadow(0px 8px 22px rgba(0,0,0,.55))'
      ac.el.style.opacity = '1'
      ac.rotator.style.transform = 'none'
    })
    sticky.style.height = content.offsetHeight + getMobReserve() + 'px'
    sticky.style.minHeight = '0'
  }
  const clearMobileOverrides = () => {
    sticky.style.height = ''
    sticky.style.minHeight = ''
  }
  const getRawTarget = () => {
    const rect = root.getBoundingClientRect()
    const scroll = root.offsetHeight - window.innerHeight
    if (scroll <= 0) return 1
    return clamp(-rect.top / scroll, 0, 1)
  }
  const snapBoundary = (v: number) => (v <= BOUNDARY_SNAP ? 0 : v >= 1 - BOUNDARY_SNAP ? 1 : v)

  let cur = 0
  let tgt = 0
  let last = -1
  let rafId: number | null = null
  let tickId: number | null = null
  let settled = false
  const orbOffsets = [
    { mx: 0.018, my: 0.012 },
    { mx: -0.014, my: 0.016 },
    { mx: 0.01, my: -0.018 },
    { mx: -0.02, my: -0.01 },
  ]
  let orbMX = 0
  let orbMY = 0

  const applyOrbParallax = () => {
    if (reducedMotion) return
    orbs.forEach((orb, idx) => {
      const off = orbOffsets[idx] || { mx: 0, my: 0 }
      orb.style.transform =
        'translate(' + (orbMX * stageW * off.mx).toFixed(1) + 'px,' + (orbMY * stageH * off.my).toFixed(1) + 'px)'
    })
  }
  const applyContent = (p: number) => {
    const t = easeOutCubic(clamp((p - 0.2) / 0.65, 0, 1))
    content.style.marginTop = Math.round(lerp(0, getContentMT(), t)) + 'px'
  }
  const applyCard = (ac: (typeof activeCards)[number], p: number) => {
    const i = ac.poolIdx
    const cfg = POOL[i]
    const sp = clamp(p - cfg.stagger, 0, 1)
    const st = cfg.start
    const en = getEnd(i)
    const u = easeOutExpo(sp)
    const dX = en.x < 0 ? -1 : en.x === 0 ? 0 : 1
    const midX = lerp(st.x, en.x, 0.5) + dX * 44
    const midY = lerp(st.y, en.y, 0.5) - 60
    const u1 = 1 - u
    const tx = u1 * u1 * st.x + 2 * u1 * u * midX + u * u * en.x
    const ty = u1 * u1 * st.y + 2 * u1 * u * midY + u * u * en.y
    const s = lerp(st.s, cfg.end.s, easeOutExpo(sp))
    const rz = st.rz * (1 - easeOutCubic(sp)) + cfg.end.rz * easeOutCubic(clamp((sp - 0.7) / 0.3, 0, 1))
    const ryDeg = cfg.spinDir * 180 * easeInOutSine(sp)
    ac.el.style.transform =
      'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0)' +
      ' rotateZ(' + rz.toFixed(2) + 'deg)' +
      ' rotateY(' + ryDeg.toFixed(2) + 'deg)' +
      ' scale(' + s.toFixed(4) + ')'
    ac.rotator.style.transform = 'none'
    const spreadAmt = easeOutCubic(clamp((sp - 0.3) / 0.7, 0, 1))
    const facingAmt = Math.abs(Math.cos((ryDeg * Math.PI) / 180))
    if (spreadAmt > 0.02 && facingAmt > 0.15) {
      const blur = Math.round(lerp(6, 36, spreadAmt))
      const shOp = (lerp(0, 0.55, spreadAmt) * facingAmt).toFixed(2)
      const shY = Math.round(lerp(3, 16, spreadAmt))
      ac.el.style.filter = 'drop-shadow(0px ' + shY + 'px ' + blur + 'px rgba(0,0,0,' + shOp + '))'
    } else {
      ac.el.style.filter = 'drop-shadow(0px 8px 22px rgba(0,0,0,.50))'
    }
    ac.el.style.opacity = lerp(0.9, 1, easeOutExpo(sp)).toFixed(3)
  }

  const renderAll = () => {
    rafId = null
    if (Math.abs(cur - last) < SNAP_THRESHOLD) return
    last = cur
    content.style.zIndex = cur < SPREAD_THRESHOLD ? '10' : '2'
    applyContent(cur)
    activeCards.forEach((ac) => applyCard(ac, cur))
  }
  const schedule = () => {
    if (!rafId) rafId = requestAnimationFrame(renderAll)
  }
  const tick = () => {
    if (disposed) return
    tgt = snapBoundary(getRawTarget())
    const d = tgt - cur
    if (Math.abs(d) > SNAP_THRESHOLD) {
      cur += d * 0.1
      cur = snapBoundary(cur)
      settled = false
      schedule()
    } else if (!settled) {
      cur = tgt
      settled = true
      schedule()
    }
    tickId = requestAnimationFrame(tick)
  }

  const applyStatic = () => {
    measure()
    content.style.zIndex = '10'
    content.style.marginTop = getContentMT() + 'px'
    activeCards.forEach((ac) => {
      const i = ac.poolIdx
      const en = getEnd(i)
      ac.el.style.transform =
        'translate3d(' + en.x.toFixed(1) + 'px,' + en.y.toFixed(1) + 'px,0) rotateZ(' + getFanRz(i) +
        'deg) rotateY(' + POOL[i].spinDir * 180 + 'deg) scale(1)'
      ac.rotator.style.transform = 'none'
      ac.el.style.filter = 'drop-shadow(0px 14px 40px rgba(0,0,0,.55))'
      ac.el.style.opacity = '1'
    })
  }

  let mobMode = false
  const setupMode = () => {
    measure()
    if (isMobile()) {
      if (!mobMode) {
        mobMode = true
        root.style.height = 'auto'
      }
      applyMobileFan()
    } else if (mobMode) {
      mobMode = false
      root.style.height = ''
      clearMobileOverrides()
    }
  }

  const listen = (target: Window | HTMLElement, type: string, fn: EventListener) => {
    target.addEventListener(type, fn, { passive: true })
    offs.push(() => target.removeEventListener(type, fn))
  }

  if (reducedMotion) {
    setupMode()
    if (!isMobile()) applyStatic()
    listen(window, 'resize', () => {
      setupMode()
      if (!isMobile()) applyStatic()
    })
  } else {
    listen(sticky, 'mousemove', (ev) => {
      if (isMobile()) return
      const e = ev as MouseEvent
      const r = sticky.getBoundingClientRect()
      orbMX = (e.clientX - r.left - r.width * 0.5) / (r.width * 0.5)
      orbMY = (e.clientY - r.top - r.height * 0.5) / (r.height * 0.5)
      applyOrbParallax()
    })
    listen(sticky, 'mouseleave', () => {
      orbMX = 0
      orbMY = 0
      applyOrbParallax()
    })
    let rt: ReturnType<typeof setTimeout> | undefined
    listen(window, 'resize', () => {
      clearTimeout(rt)
      rt = setTimeout(() => {
        setupMode()
        if (!isMobile()) {
          settled = false
          last = -1
          schedule()
          if (tickId === null) tickId = requestAnimationFrame(tick)
        }
      }, 80)
    })
    offs.push(() => clearTimeout(rt))

    setupMode()
    if (!isMobile()) tickId = requestAnimationFrame(tick)
  }

  return () => {
    disposed = true
    if (rafId) cancelAnimationFrame(rafId)
    if (tickId) cancelAnimationFrame(tickId)
    offs.forEach((f) => f())
  }
}
