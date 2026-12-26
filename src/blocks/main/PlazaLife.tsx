import { useEffect, useRef } from 'react'
import { useI18n } from '../../platform/i18n'
import { pcText } from '../../platform/ui/pcText'
import { cover, depth, IMG_H, IMG_W, near, nextStep, PEOPLE, SEATED, TALKS, type Person, type Pt } from './plazaLifeLogic'

type P = Person & { x: number; y: number; y0: number; i: number; dir: 1 | -1; to: Pt | null; wait: number; busy: number; cool: number; face: number; walk: number; step: number; v: number; ph: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = no; m.src = src })

/** 사람들이 걷고 멈추고 만나면 마주 보고 인사한다. 화면에 보일 때만 돈다. */
function start(cv: HTMLCanvasElement, says: HTMLElement, empty: HTMLImageElement, sheet: HTMLImageElement, say: (k: (typeof TALKS)[number][number]) => string) {
  const g = cv.getContext('2d'); if (!g) return () => {}
  const back = document.createElement('canvas'); let W = 0, H = 0, fit = cover(1, 1), raf = 0, last = 0, seen = true, talk = 2, turn = 0
  const lines: { el: HTMLElement; at: () => Pt; from: number; end: number }[] = []; let now = 0
  const ps: P[] = PEOPLE.map((p) => ({ ...p, x: p.way[0][0], y: p.way[0][1], y0: p.way[0][1], i: 0, dir: 1, to: null, wait: rnd(0, 3.5), busy: 0, cool: rnd(1, 5), face: 1, walk: 0, step: 0, v: rnd(15, 22), ph: rnd(0, 6) }))

  const size = () => {
    const r = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return
    cv.width = back.width = Math.round(W * r); cv.height = back.height = Math.round(H * r); fit = cover(W, H)
    const b = back.getContext('2d'); if (b) { b.imageSmoothingQuality = 'high'; b.setTransform(r, 0, 0, r, 0, 0); b.drawImage(empty, fit.dx, fit.dy, IMG_W * fit.k, IMG_H * fit.k) }
    if (last) draw()
  }
  const speak = (at: () => Pt, text: string, from: number) => { const el = document.createElement('span'); el.textContent = text; el.hidden = true; says.appendChild(el); lines.push({ el, at, from: now + from, end: now + from + 2.6 }) }
  const headOf = (p: P): Pt => [p.x, p.y - (p.at[4] - p.at[5]) * depth(p.y, p.y0)]
  const clear = ([x, y]: Pt) => lines.every((l) => { const [a, b] = l.at(); return Math.abs(a - x) * fit.k > 130 || Math.abs(b - y) * fit.k > 44 })
  const inCard = ([x, y]: Pt) => { const l = x * fit.k + fit.dx, t = y * fit.k + fit.dy; return l > 20 && l < W - 20 && t > 40 && t < H - 40 }
  const look = (a: P, b: P) => { a.face = (b.x >= a.x ? 1 : -1) * (a.left ? -1 : 1) }

  function tick(dt: number) {
    now += dt
    for (const p of ps) {
      p.cool -= dt
      let go = 0
      if (p.busy > 0) p.busy -= dt
      else if (p.wait > 0) p.wait -= dt
      else if (p.way.length > 1) {
        if (!p.to) { [p.i, p.dir] = nextStep(p.i, p.dir, p.way.length); const [x, y] = p.way[p.i]; p.to = [x + rnd(-5, 5), y + rnd(-4, 4)]; p.face = (p.to[0] >= p.x ? 1 : -1) * (p.left ? -1 : 1) }
        const dx = p.to[0] - p.x, dy = p.to[1] - p.y, d = Math.hypot(dx, dy), m = p.v * p.walk * dt; go = d > 5 ? 1 : 0.4
        if (d < 1.2) { p.to = null; if (Math.random() < 0.55) p.wait = rnd(0.8, 3.5) } else { p.x += (dx / d) * Math.min(m, d); p.y += (dy / d) * Math.min(m, d); p.step += m / 5.2 }
      }
      p.walk += (go - p.walk) * Math.min(1, dt * 6); if (go && p.walk < 0.12) p.walk = 0.12
    }
    talk -= dt
    if (talk <= 0 && lines.length < 3) {
      const [q, a] = TALKS[turn++ % TALKS.length]; const free = ps.filter((p) => p.busy <= 0 && p.cool <= 0 && inCard(headOf(p)) && clear(headOf(p)))
      const pairs = free.flatMap((p, i) => free.slice(i + 1).filter((o) => near([p.x, p.y], [o.x, o.y])).map((o) => [p, o]))
      if (pairs.length && Math.random() < 0.75) {
        const [p, o] = pairs[Math.floor(Math.random() * pairs.length)]; look(p, o); look(o, p); p.busy = o.busy = 5.6; p.cool = o.cool = rnd(12, 18)
        speak(() => headOf(p), say(q), 0.3); speak(() => headOf(o), say(a), 2.9); talk = rnd(3.2, 4.6)
      } else {
        const s = SEATED.filter((c) => inCard(c) && clear(c)); const at = s[Math.floor(Math.random() * s.length)]
        if (at) speak(() => at, say(q), 0)
        talk = rnd(1.8, 3)
      }
    }
    for (let i = lines.length - 1; i >= 0; i--) {
      const l = lines[i]; if (now >= l.end) { l.el.remove(); lines.splice(i, 1); continue }
      if (now < l.from) continue
      l.el.hidden = false; const [x, y] = l.at(), w = l.el.offsetWidth, cx = x * fit.k + fit.dx, left = Math.max(6, Math.min(W - w - 6, cx - w / 2))
      l.el.style.transform = `translate(${left.toFixed(1)}px,${Math.max(4, y * fit.k + fit.dy - l.el.offsetHeight - 7).toFixed(1)}px)`; l.el.style.setProperty('--t', `${Math.max(9, Math.min(w - 9, cx - left)).toFixed(1)}px`)
    }
  }
  function body(p: P) {
    const [sx, w, h, fx, fy, top] = p.at, s = depth(p.y, p.y0), hip = top + (fy - top) * 0.62, sw = Math.sin(p.step), a = p.walk
    const idle = Math.sin(now * 1.3 + p.ph) * (1 - a)
    g!.save(); g!.translate(p.x, p.y)
    g!.fillStyle = 'rgba(22,32,38,.24)'; g!.beginPath(); g!.ellipse(1, 0, 10 * s, 3.2 * s, 0, 0, 7); g!.fill()
    g!.scale(p.face * s, s)
    // 다리: 좌우 반쪽을 엉덩이 높이에서 번갈아 내딛고 든다
    for (const [side, dir] of [[0, 1], [1, -1]]) {
      const x0 = side ? fx : 0, x1 = side ? w : fx, k = sw * dir * a, lift = Math.max(0, Math.cos(p.step) * dir) * 2.4 * a
      g!.save(); g!.translate(0, hip - fy); g!.transform(1, 0, k * 0.2, 1 - lift / (fy - hip), 0, 0); g!.drawImage(sheet, sx + x0, hip, x1 - x0, h - hip, x0 - fx, 0, x1 - x0, h - hip); g!.restore()
    }
    // 몸: 걸을 때 살짝 들썩이고, 서 있을 때는 천천히 기우뚱
    g!.translate(0, hip - fy); g!.rotate(sw * 0.028 * a + idle * 0.022); g!.translate(0, -Math.abs(Math.cos(p.step)) * 1.3 * a)
    g!.drawImage(sheet, sx, 0, w, hip + 1.5, -fx, -hip, w, hip + 1.5); g!.restore()
  }
  function draw() {
    const r = cv.width / W; g!.setTransform(1, 0, 0, 1, 0, 0); g!.drawImage(back, 0, 0); g!.setTransform(fit.k * r, 0, 0, fit.k * r, fit.dx * r, fit.dy * r); g!.imageSmoothingQuality = 'high'
    ps.slice().sort((p, o) => p.y - o.y).forEach(body)
  }
  const loop = (t: number) => { raf = requestAnimationFrame(loop); if (t - last < 30) return; const dt = Math.min(0.06, (t - last) / 1000); last = t; if (W) { tick(dt); draw() } }
  const run = () => { cancelAnimationFrame(raf); if (seen && !document.hidden) raf = requestAnimationFrame(loop) }
  const ro = new ResizeObserver(size); ro.observe(cv); size()
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run() }); io.observe(cv)
  document.addEventListener('visibilitychange', run)
  return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', run); lines.forEach((l) => l.el.remove()) }
}

/** 광장 입구 그림의 움직임. 움직임 줄이기 설정이거나 그림을 못 받으면 뒤에 있는 원본 그림이 그대로 보인다. */
export default function PlazaLife() {
  const cv = useRef<HTMLCanvasElement>(null), says = useRef<HTMLSpanElement>(null); const { language } = useI18n()
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stop = () => {}, off = false
    Promise.all([load('/photos/home/plaza-empty.webp'), load('/photos/home/plaza-people.webp')]).then(([e, s]) => { if (!off && cv.current && says.current) stop = start(cv.current, says.current, e, s, pcText(language)) }).catch(() => {})
    return () => { off = true; stop() }
  }, [language])
  return <><canvas ref={cv} aria-hidden="true" /><span ref={says} className="pc-says" aria-hidden="true" /></>
}
