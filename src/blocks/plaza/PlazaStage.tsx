import { useEffect, useRef } from 'react'
import { useI18n } from '../../platform/i18n'
import { DESIGN } from '../../platform/theme/designAssets'
import './plazaStage.css'

// 광장 무대 좌표는 원본 사진(941x1672) 픽셀 기준. 아래쪽 광장 바닥(VIEW_Y0 이하)만 보여 준다.
const IMG_W = 941, VIEW_Y0 = 1000, VIEW_H = 672, HORIZON = 650, REF_Y = 1500
const FLOOR = { x0: 40, x1: 900, y0: 1130, y1: 1640 }
const SAY = ['plaza.say1', 'plaza.say2', 'plaza.say3', 'plaza.say4', 'plaza.say5'] as const
const NPCS = [
  { id: 'man1', w: 42, x: 730, y: 1360, v: 34 }, { id: 'man2', w: 44, x: 560, y: 1560, v: 30 },
  { id: 'girl', w: 41, x: 340, y: 1450, v: 30 }, { id: 'boy', w: 24, x: 300, y: 1425, v: 30 },
  { id: 'dog', w: 51, x: 380, y: 1460, v: 60 },
]
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const scale = (y: number) => Math.max(.4, (y - HORIZON) / (REF_Y - HORIZON))

type Actor = { el: HTMLDivElement; x: number; y: number; tx: number | null; ty: number; v: number; vc: number; face: 1 | -1; wander: boolean; bob: number }

function mount(root: HTMLDivElement, me: HTMLElement, say: (k: string) => string, reduce: boolean): () => void {
  let alive = true, raf = 0
  const timers = new Set<number>(); const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); if (alive) fn() }, ms); timers.add(id) }
  const setK = () => root.style.setProperty('--k', String(root.clientWidth / IMG_W)); setK()
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(setK) : null; ro?.observe(root)

  const place = (a: Actor, r: number) => {
    a.el.style.left = `${(a.x / IMG_W) * 100}%`; a.el.style.top = `${((a.y - VIEW_Y0) / VIEW_H) * 100}%`; a.el.style.zIndex = String(Math.round(a.y))
    a.el.style.setProperty('--s', scale(a.y).toFixed(3)); a.el.style.setProperty('--f', String(a.face))
    a.el.style.setProperty('--b', `${(-Math.abs(Math.sin(a.bob * Math.PI * 2)) * 1.6 * r).toFixed(2)}%`)
  }
  const myActor: Actor = { el: me as HTMLDivElement, x: 470, y: 1500, tx: null, ty: 0, v: 70, vc: 0, face: 1, wander: false, bob: 0 }
  const actors: Actor[] = NPCS.map((n) => {
    const el = document.createElement('div'); el.className = 'pa'; el.style.setProperty('--w', String(n.w))
    el.innerHTML = `<div class="pa-in"><img alt="" src="/design/plaza/${n.id}.png"></div>`; root.appendChild(el)
    return { el, x: n.x, y: n.y, tx: null, ty: 0, v: n.v, vc: 0, face: 1, wander: true, bob: Math.random() }
  })
  const all = [myActor, ...actors]; all.forEach((a) => place(a, 0))

  const walkTo = (a: Actor, x: number, y: number) => { a.tx = clamp(x, FLOOR.x0, FLOOR.x1); a.ty = clamp(y, FLOOR.y0, FLOOR.y1) }
  const onTap = (e: PointerEvent) => {
    const r = root.getBoundingClientRect(); walkTo(myActor, ((e.clientX - r.left) / r.width) * IMG_W, VIEW_Y0 + ((e.clientY - r.top) / r.height) * VIEW_H)
  }
  root.addEventListener('pointerdown', onTap)
  const bubble = (a: Actor) => {
    const b = document.createElement('span'); b.className = 'pa-bub'; b.textContent = say(SAY[Math.floor(Math.random() * SAY.length)])
    a.el.querySelector('.pa-in')?.appendChild(b); later(() => b.remove(), 2400)
  }
  const plan = (a: Actor) => { if (!a.wander) return; later(() => { if (a.tx == null) walkTo(a, a.x + (Math.random() * 220 - 110), a.y + (Math.random() * 90 - 45)); later(() => plan(a), 800 + Math.random() * 3500) }, 500) }
  actors.forEach((a, i) => later(() => plan(a), 300 + i * 700))
  if (!reduce) later(function talk() { const a = actors[Math.floor(Math.random() * actors.length)]; if (a !== actors[4]) bubble(a); later(talk, 2500 + Math.random() * 2500) }, 1500)

  let last = 0
  const frame = (ts: number) => {
    if (!alive) return
    const dt = Math.min(.05, ts / 1000 - last || .016); last = ts / 1000
    if (!document.hidden && !reduce) for (const a of all) {
      let moving = false; const vmax = a.v * Math.max(.55, scale(a.y))
      if (a.tx != null) {
        const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy)
        if (d < 2.5) a.tx = null
        else { a.vc += (vmax * Math.min(1, .25 + d / 28) - a.vc) * Math.min(1, dt * 5); const m = Math.min(d, a.vc * dt); a.x += dx / d * m; a.y += dy / d * m; if (Math.abs(dx) > 1.2) a.face = dx < 0 ? -1 : 1; moving = true }
      }
      if (!moving) a.vc *= Math.max(0, 1 - dt * 7)
      a.bob += a.vc * dt / 20; place(a, Math.min(1, a.vc / vmax))
    }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return () => { alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); ro?.disconnect(); root.removeEventListener('pointerdown', onTap); actors.forEach((a) => a.el.remove()) }
}

/** 광장 안쪽 무대: 바닥을 누르면 내 캐릭터가 걸어가고, 배경 주민은 오가며 인사한다(주민은 진짜 접속자가 아닌 장식, 각자 화면에서만 동작). */
export default function PlazaStage({ name, children }: { name: string; children?: React.ReactNode }) {
  const { t } = useI18n(); const root = useRef<HTMLDivElement>(null); const me = useRef<HTMLDivElement>(null); const tr = useRef(t); tr.current = t
  useEffect(() => {
    if (!root.current || !me.current) return
    const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    return mount(root.current, me.current, (k) => (tr.current as (k: string) => string)(k), reduce)
  }, [])
  return (
    <div className="pstage" ref={root} data-testid="stage" aria-label={t('plaza.stage')} style={DESIGN.plazaBackdrop ? { backgroundImage: `url(${DESIGN.plazaBackdrop})` } : undefined}>
      <div className="pa pa-me" ref={me} title={name}><div className="pa-in"><span className="pa-ring">{name.slice(0, 1)}</span></div></div>
      {children}
      <p className="pstage-tip">{t('plaza.tap')}</p>
    </div>
  )
}
