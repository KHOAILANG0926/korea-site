import { useEffect, useRef } from 'react'
import { useI18n } from '../../platform/i18n'
import { HORIZON as _H, IMG_H, IMG_W, SAY_KEYS, WALKERS, closeEnough, depth, nearestIndex, nextChainIndex, type Pt, type Walker } from './heroLifeLogic'
import './heroLife.css'

void _H
const BOAT = '<svg viewBox="0 0 28 24" xmlns="http://www.w3.org/2000/svg"><ellipse cx="14" cy="21.5" rx="13" ry="1.6" fill="#fff" opacity=".35"/><path d="M3 16h22l-3.5 5h-15z" fill="#8a5a36"/><path d="M3 16h22l-.6 1.2H3.6z" fill="#b98457"/><path d="M13 2v13H4z" fill="#fff6e6"/><path d="M15 5v10h8z" fill="#f2d5ad"/><rect x="13.3" y="1.5" width=".8" height="14.5" fill="#6b4a2c"/></svg>'
const BIRD = '<svg viewBox="0 0 20 10" xmlns="http://www.w3.org/2000/svg"><path d="M1 6Q5 0 10 6Q15 0 19 6" fill="none" stroke="#4b3f36" stroke-width="1.6" stroke-linecap="round"/></svg>'
const px = (x: number) => `${(x / IMG_W) * 100}%`
const py = (y: number) => `${(y / IMG_H) * 100}%`

type P = Walker & { x: number; y: number; y0: number; vc: number; phase: number; face: 1 | -1; tx: number | null; ty: number; cb: (() => void) | null; state: 'idle' | 'walk' | 'chat'; ci: number | null; dir: 1 | -1; cool: number; el: HTMLDivElement; inner: HTMLDivElement; bob: HTMLDivElement }

/** 사람들이 걷고 멈추고 인사를 나누는 장면. 진짜 접속자가 아닌 장식이며 각자 화면에서만 돈다. */
function startLife(root: HTMLDivElement, say: (k: string) => string, reduce: boolean): () => void {
  const timers = new Set<number>(); let raf = 0, alive = true
  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); if (alive) fn() }, ms); timers.add(id) }
  const setK = () => root.style.setProperty('--k', String(root.clientWidth / IMG_W))
  setK(); const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(setK) : null; ro?.observe(root)

  const ps: P[] = WALKERS.map((w) => {
    const el = document.createElement('div'); el.className = 'hp'; el.style.setProperty('--w', String(w.w))
    el.innerHTML = `<div class="hp-in"><div class="hp-bob"><img alt="" src="/design/life/${w.id}.png"></div></div>`
    root.appendChild(el)
    return { ...w, x: w.fx, y: w.fy, y0: w.fy, vc: 0, phase: Math.random(), face: Math.random() < .5 ? 1 : -1, tx: null, ty: 0, cb: null, state: 'idle', ci: null, dir: 1, cool: 0, el, inner: el.querySelector('.hp-in') as HTMLDivElement, bob: el.querySelector('.hp-bob') as HTMLDivElement }
  })

  function place(p: P, r = 0, sw = 0) {
    p.el.style.left = px(p.x); p.el.style.top = py(p.y); p.el.style.zIndex = String(Math.round(p.y))
    p.el.style.setProperty('--s', depth(p.y, p.y0).toFixed(3)); p.el.style.setProperty('--f', String(p.face))
    p.bob.style.transform = `translateY(${(-Math.abs(sw) * 1.6 * r).toFixed(2)}%) rotate(${(sw * 1.2 * r + p.face * 2.2 * r).toFixed(2)}deg)`
  }
  ps.forEach((p) => place(p))
  if (reduce) return () => { alive = false; ro?.disconnect(); ps.forEach((p) => p.el.remove()) }

  const goTo = (p: P, x: number, y: number, cb: () => void) => { p.tx = x; p.ty = y; p.cb = cb; p.state = 'walk' }
  const bubble = (p: P, text: string, left = false, up = 0) => {
    const d = depth(p.y, p.y0); const b = document.createElement('span'); b.className = 'hp-bub'; b.textContent = text
    if (left) b.style.setProperty('--bx', '-85%'); if (up) b.style.marginBottom = `${1.6 + up}em`; b.style.fontSize = `${Math.min(22, 10.5 / Math.max(.35, d))}px`; p.inner.appendChild(b); b.style.animationDuration = '2.2s'; later(() => b.remove(), 2300)
  }
  // 같은 곳에서 말풍선이 겹치지 않게: 혼자 하는 말은 가까이 말풍선이 있으면 건너뛰고, 동시에 최대 4개만 띄운다.
  const live: { p: P; until: number }[] = []
  const speak = (p: P, chat = false, left = false, up = 0) => {
    const n = Date.now(); while (live.length && live[0].until < n) live.shift()
    if (live.length >= 3 || (!chat && live.some((l) => l.p !== p && Math.hypot(l.p.x - p.x, (l.p.y - p.y) * 1.6) < 160))) return
    live.push({ p, until: n + 2300 }); bubble(p, say(SAY_KEYS[Math.floor(Math.random() * SAY_KEYS.length)]), left, up)
  }

  function chainStep(p: P) {
    const c = p.chain as Pt[]
    if (p.ci == null) { p.ci = nearestIndex(c, p.x, p.y); p.dir = Math.random() < .5 ? 1 : -1 }
    const n = nextChainIndex(p.ci, p.dir, c.length); p.ci = n.i; p.dir = n.dir
    const node = c[p.ci]; goTo(p, node[0] + (Math.random() * 12 - 6), node[1] + (Math.random() * 8 - 4), () => rest(p, 300, 2200))
  }
  function wander(p: P) {
    const z = (p.way ?? p.chain) as Pt[]; const w = z[Math.floor(Math.random() * z.length)]
    goTo(p, w[0] + (Math.random() * 14 - 7), w[1] + (Math.random() * 10 - 5), () => rest(p, 1500, 3500))
  }
  function rest(p: P, min: number, span: number) { p.state = 'idle'; later(() => { if (p.state === 'idle') plan(p) }, min + Math.random() * span) }
  function plan(p: P) { if (p.state !== 'idle') return; if (p.chain && Math.random() < .88) chainStep(p); else wander(p) }
  ps.forEach((p, i) => later(() => plan(p), 400 + i * 900))

  function chatNow(a: P, b: P, t: number) {
    a.state = b.state = 'chat'; a.tx = b.tx = null; a.cb = b.cb = null; a.cool = b.cool = t + 22
    a.face = a.x <= b.x ? 1 : -1; b.face = a.face === 1 ? -1 : 1
    const aLeft = a.x > b.x; speak(a, true, aLeft); later(() => speak(b, true, !aLeft), 2400); later(() => speak(a, true, aLeft), 4800)
    later(() => { a.state = b.state = 'idle'; plan(a); plan(b) }, 7000)
  }

  function step(p: P, dt: number) {
    let moving = false; const vmax = p.v * Math.max(.55, depth(p.y, p.y0))
    if (p.tx != null) {
      const dx = p.tx - p.x, dy = p.ty - p.y, dist = Math.hypot(dx, dy)
      if (dist < 2.5) { p.tx = null; const c = p.cb; p.cb = null; if (c) c() }
      else {
        p.vc += (vmax * Math.min(1, .25 + dist / 28) - p.vc) * Math.min(1, dt * 5)
        const m = Math.min(dist, p.vc * dt); p.x += dx / dist * m; p.y += dy / dist * m
        if (Math.abs(dx) > 1.2) p.face = dx < 0 ? -1 : 1; moving = true
      }
    }
    if (!moving) p.vc += (0 - p.vc) * Math.min(1, dt * 7)
    ps.forEach((o) => { if (o === p) return; const ox = p.x - o.x, oy = (p.y - o.y) * 1.6, d = Math.hypot(ox, oy); if (d < 30 && d > .1) { const f = (30 - d) / 30 * 30 * dt; p.x += ox / d * f; p.y += oy / d * f / 1.6 } })
    p.phase += p.vc * dt / 20
    place(p, Math.min(1, p.vc / vmax), Math.sin(p.phase * Math.PI * 2))
  }

  let last = 0, lastProx = 0, lastSolo = 0, now = 0
  const frame = (ts: number) => {
    if (!alive) return
    const t = ts / 1000; const dt = Math.min(.05, t - last || .016); last = t; now += dt
    if (!document.hidden) {
      if (now - lastSolo > 2.2) { lastSolo = now; const c = ps.filter((q) => q.state !== 'chat'); const q = c[Math.floor(Math.random() * c.length)]; if (q && Math.random() < .6) speak(q) }
      if (now - lastProx > .4) {
        lastProx = now; const ok = ps.filter((q) => q.cool < now && q.state !== 'chat')
        outer: for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) if (closeEnough(ok[i], ok[j])) { chatNow(ok[i], ok[j], now); break outer }
      }
      ps.forEach((p) => step(p, dt))
    }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return () => { alive = false; cancelAnimationFrame(raf); timers.forEach((id) => clearTimeout(id)); ro?.disconnect(); ps.forEach((p) => p.el.remove()) }
}

export default function HeroLife() {
  const { t } = useI18n(); const root = useRef<HTMLDivElement>(null); const tr = useRef(t); tr.current = t
  useEffect(() => {
    const el = root.current; if (!el) return
    const reduce = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    return startLife(el, (k) => (tr.current as (k: string) => string)(k), reduce)
  }, [])
  const boat = (x0: number, x1: number, y: number, d: number, dl: number, flip = false) => (
    <div className="hl-boat" style={{ top: py(y), ['--x0' as string]: px(x0), ['--x1' as string]: px(x1), ['--d' as string]: `${d}s`, ['--dl' as string]: `${dl}s`, ...(flip ? { scale: '-1 1' } : {}) } as React.CSSProperties} dangerouslySetInnerHTML={{ __html: BOAT }} />
  )
  const bird = (y: number, d: number, dl: number) => <div className="hl-bird" style={{ top: py(y), ['--d' as string]: `${d}s`, ['--dl' as string]: `${dl}s` } as React.CSSProperties} dangerouslySetInnerHTML={{ __html: BIRD }} />
  return (
    <div className="hlife" ref={root} aria-hidden="true" data-testid="hero-life">
      <div className="hl-patch" />
      {boat(505, 700, 820, 46, -8)}{boat(700, 520, 836, 62, -30, true)}
      {bird(540, 34, -4)}{bird(575, 41, -19)}{bird(515, 52, -33)}
      {[[560, 835, 0], [640, 860, 1.1], [700, 845, 2], [600, 880, .6], [520, 868, 1.7]].map(([x, y, dl]) => <i key={`${x}${y}`} className="hl-glint" style={{ left: px(x), top: py(y), animationDelay: `${-dl}s` }} />)}
    </div>
  )
}
