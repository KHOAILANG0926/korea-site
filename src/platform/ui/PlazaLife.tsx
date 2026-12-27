import { useEffect, useRef } from 'react'
import { useI18n } from '../i18n'
import { pcText } from './pcText'
import { cover, CROWD, depth, IMG_H, IMG_W, near, nextStep, PEOPLE, SEATED, TALKS, type Person, type Pt } from './plazaLifeLogic'

type P = Person & { x: number; y: number; y0: number; vx: number; vy: number; i: number; dir: 1 | -1; to: Pt | null; stop: boolean; wait: number; busy: number; talk: number; cool: number; face: number; want: number; walk: number; step: number; v: number; ph: number }
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
/** 한 걸음의 반(그림 픽셀). 발이 바닥에서 미끄러지지 않게 걷는 거리와 맞춘다. */
const STRIDE = 5.6
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = no; m.src = src })

/** 사람들이 걷고 멈추고 만나면 마주 보고 인사한다. 화면에 보일 때만 돈다. */
function start(cv: HTMLCanvasElement, says: HTMLElement | null, empty: HTMLImageElement, sheet: HTMLImageElement, say: (k: (typeof TALKS)[number][number]) => string) {
  const g = cv.getContext('2d'); if (!g) return () => {}
  const back = document.createElement('canvas'); let W = 0, H = 0, fit = cover(1, 1), raf = 0, last = 0, seen = true, talk = 2, turn = 0
  const lines: { el: HTMLElement; at: () => Pt; from: number; end: number }[] = []; let now = 0
  const ps: P[] = PEOPLE.map((p) => ({ ...p, x: p.way[0][0], y: p.way[0][1], y0: p.way[0][1], i: 0, vx: 0, vy: 0, dir: 1, to: null, stop: true, wait: rnd(0, 2.5), busy: 0, talk: 0, cool: rnd(1, 5), face: 1, want: 1, walk: 0, step: 0, v: rnd(14, 23), ph: rnd(0, 6) }))

  const size = () => {
    const r = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return
    cv.width = back.width = Math.round(W * r); cv.height = back.height = Math.round(H * r); fit = cover(W, H)
    const b = back.getContext('2d'); if (b) { b.imageSmoothingQuality = 'high'; b.setTransform(r, 0, 0, r, 0, 0); b.drawImage(empty, fit.dx, fit.dy, IMG_W * fit.k, IMG_H * fit.k) }
    if (last) draw()
  }
  const speak = (at: () => Pt, text: string, from: number) => { if (!says) return; const el = document.createElement('span'); el.textContent = text; el.hidden = true; says.appendChild(el); lines.push({ el, at, from: now + from, end: now + from + 2.6 }) }
  const headOf = (p: P): Pt => [p.x, p.y - (p.at[4] - p.at[5]) * depth(p.y, p.y0)]
  const clear = ([x, y]: Pt) => lines.every((l) => { const [a, b] = l.at(); return Math.abs(a - x) * fit.k > 130 || Math.abs(b - y) * fit.k > 44 })
  const inCard = ([x, y]: Pt) => { const l = x * fit.k + fit.dx, t = y * fit.k + fit.dy; return l > 20 && l < W - 20 && t > 40 && t < H - 40 }
  const look = (a: P, b: P) => { a.want = (b.x >= a.x ? 1 : -1) * (a.left ? -1 : 1) }

  function tick(dt: number) {
    now += dt
    for (const p of ps) {
      p.cool -= dt; p.talk -= dt
      if (p.face !== p.want) { p.face += p.want * dt * 5; if (Math.abs(p.face) < 0.5) p.face = p.want * 0.5; if (p.face * p.want > 1) p.face = p.want }
      let gx = 0, gy = 0
      if (p.busy > 0) p.busy -= dt
      else if (p.wait > 0) p.wait -= dt
      else if (p.way.length > 1) {
        if (!p.to) { [p.i, p.dir] = nextStep(p.i, p.dir, p.way.length); const [x, y] = p.way[p.i]; p.to = [x + rnd(-6, 6), y + rnd(-4, 4)]; p.stop = Math.random() < 0.5 }
        const dx = p.to[0] - p.x, dy = p.to[1] - p.y, d = Math.hypot(dx, dy) || 1
        // 멈출 곳에서는 서서히 느려지고, 지나갈 곳에서는 모퉁이를 둥글게 돈다
        const sp = p.v * (1 + 0.14 * Math.sin(now * 0.7 + p.ph)) * (p.stop ? Math.min(1, 0.25 + d / 22) : 1); gx = (dx / d) * sp; gy = (dy / d) * sp
        if (d < (p.stop ? 1.5 : 11)) { p.to = null; if (p.stop) p.wait = rnd(1, 4) }
        for (const o of ps) if (o !== p) { const ax = p.x - o.x, ay = (p.y - o.y) * 1.6, r = Math.hypot(ax, ay) || 1; if (r < 26) { gx += (ax / r) * (26 - r) * 0.5; gy += (ay / r) * (26 - r) * 0.3 } }
      }
      const e = Math.min(1, dt * 3.2); p.vx += (gx - p.vx) * e; p.vy += (gy - p.vy) * e; p.x += p.vx * dt; p.y += p.vy * dt
      const v = Math.hypot(p.vx, p.vy); p.step += (v * dt) / (STRIDE * 0.64); p.walk += (Math.min(1, v / 11) - p.walk) * Math.min(1, dt * 7)
      if (Math.abs(p.vx) > 4) p.want = Math.sign(p.vx) * (p.left ? -1 : 1)
    }
    talk -= dt
    if (says && talk <= 0 && lines.length < 3) {
      const [q, a] = TALKS[turn++ % TALKS.length]; const free = ps.filter((p) => p.busy <= 0 && p.cool <= 0 && inCard(headOf(p)) && clear(headOf(p)))
      const pairs = free.flatMap((p, i) => free.slice(i + 1).filter((o) => near([p.x, p.y], [o.x, o.y])).map((o) => [p, o]))
      if (pairs.length && Math.random() < 0.75) {
        const [p, o] = pairs[Math.floor(Math.random() * pairs.length)]; look(p, o); look(o, p); p.busy = o.busy = 6; p.cool = o.cool = rnd(12, 18)
        speak(() => headOf(p), say(q), 0.5); speak(() => headOf(o), say(a), 3.1); p.talk = 3.1; o.talk = 5.7; talk = rnd(3.2, 4.6)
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
  // 사람 하나를 먼저 3배 크기 칸에 줄 단위로 휘어 그린 뒤 한 번에 옮긴다(줄 사이가 깨지지 않게)
  const U = 3, big = document.createElement('canvas'), one = document.createElement('canvas'); big.width = sheet.width * U; big.height = sheet.height * U; one.width = 80 * U; one.height = 104 * U
  const bg = big.getContext('2d')!, o = one.getContext('2d')!; bg.imageSmoothingQuality = 'high'; bg.drawImage(sheet, 0, 0, big.width, big.height)
  const row = (sx: number, y: number, w: number, dx: number, dy: number) => o.drawImage(big, sx * U, y * U, w * U, U + 2, (40 + dx) * U, Math.round((94 + dy) * U), w * U, U + 2)
  /** 몸을 한 줄씩 휘게 그린다 — 관절이 꺾이지 않고 이어져 움직인다. */
  function body(p: P) {
    const [sx, w, h, fx, fy, top] = p.at, s = depth(p.y, p.y0), hip = top + (fy - top) * 0.6, leg = fy - hip, a = p.walk, c = Math.sin(p.step), v = Math.hypot(p.vx, p.vy) || 1
    const side = 0.45 + 0.55 * Math.abs(p.vx / v), say = p.talk > 0 && p.talk < 2.7 ? 1 : 0, still = 1 - a
    const shift = Math.sin(now * 0.8 + p.ph) * 1.5 * still, breath = Math.sin(now * 2.1 + p.ph) * 0.35 * still, nod = say * Math.sin(now * 8.5) * 0.7, rise = (Math.abs(c) - 0.6) * -1.7 * a + breath + nod * 0.5
    g!.save(); g!.translate(p.x, p.y); g!.fillStyle = 'rgba(22,32,38,.24)'; g!.beginPath(); g!.ellipse(1, 0, 10 * s, 3.2 * s, 0, 0, 7); g!.fill(); g!.scale(p.face * s, s); o.clearRect(0, 0, one.width, one.height)
    // 다리: 한쪽이 땅을 딛고 뒤로 가는 동안 다른 쪽은 무릎을 굽혀 앞으로 나간다
    for (const d of Math.cos(p.step) > 0 ? [-1, 1] : [1, -1]) {
      const m = Math.round(fx), x0 = d < 0 ? 0 : m, x1 = d < 0 ? m : w, reach = c * d * STRIDE * a * side, up = Math.max(0, Math.cos(p.step) * d) * a
      for (let y = Math.floor(hip); y < h; y++) {
        const q = Math.max(0, Math.min(1, (y - hip) / leg)), ox = shift * (1 - q) + reach * q ** 1.25 + Math.sin(Math.PI * q) * up * 2.6 * side, oy = rise * (1 - q) - up * 3.4 * q * q
        row(sx + x0, y, x1 - x0, x0 - fx + ox, y - fy + oy)
      }
    }
    // 몸통: 엉덩이와 어깨가 반대로 살짝 돌고, 머리는 조금 늦게 따라온다
    const late = Math.sin(p.step - 0.7)
    for (let y = 0; y <= hip; y++) {
      const u = Math.max(0, Math.min(1.1, (hip - y) / (hip - top))), ox = shift * (1 - u * 0.35) + (Math.sin(Math.PI * u) * c * -0.9 + u * u * late * 0.8 + u * 1.5) * a + u * u * (nod + Math.sin(now * 0.55 + p.ph * 2) * 0.9 * still)
      row(sx, y, w, -fx + ox, y - fy + rise * (1 + u * 0.25))
    }
    g!.drawImage(one, -40, -94, 80, 104); g!.restore()
  }
  /** 걷지 않는 군중: 그림 조각을 발 쪽을 붙박아 두고 아주 조금 흔든다(가장자리는 흐려서 이음새가 없다). */
  const crowd = CROWD.map(([x, y, w, h]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const b = c.getContext('2d')!
    b.drawImage(empty, x, y, w, h, 0, 0, w, h); b.globalCompositeOperation = 'destination-in'; b.setTransform(w / 2, 0, 0, h / 2, w / 2, h / 2)
    const r = b.createRadialGradient(0, 0, 0.5, 0, 0, 1); r.addColorStop(0, '#000'); r.addColorStop(1, 'transparent'); b.fillStyle = r; b.fillRect(-1, -1, 2, 2)
    return { c, x: x + w / 2, y: y + h, w, h, f: rnd(0.9, 1.7), ph: rnd(0, 6) }
  })
  function sway(m: (typeof crowd)[number]) {
    const k = Math.sin(now * m.f + m.ph) * 0.7 + Math.sin(now * m.f * 0.43 + m.ph * 3) * 0.6
    g!.save(); g!.translate(m.x, m.y); g!.transform(1, 0, k * 0.03, 1 + Math.sin(now * m.f * 1.6 + m.ph) * 0.012, 0, 0); g!.drawImage(m.c, -m.w / 2, -m.h); g!.restore()
  }
  function draw() {
    const r = cv.width / W; g!.setTransform(1, 0, 0, 1, 0, 0); g!.drawImage(back, 0, 0); g!.setTransform(fit.k * r, 0, 0, fit.k * r, fit.dx * r, fit.dy * r); g!.imageSmoothingQuality = 'high'
    crowd.forEach(sway); ps.slice().sort((p, o) => p.y - o.y).forEach(body)
  }
  const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; if (W) { tick(dt); draw() } }
  const run = () => { cancelAnimationFrame(raf); if (seen && !document.hidden) raf = requestAnimationFrame(loop) }
  const ro = new ResizeObserver(size); ro.observe(cv); size()
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run() }); io.observe(cv)
  document.addEventListener('visibilitychange', run)
  return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', run); lines.forEach((l) => l.el.remove()) }
}

/** 광장 입구 그림의 움직임. 움직임 줄이기 설정이거나 그림을 못 받으면 뒤에 있는 원본 그림이 그대로 보인다. */
export default function PlazaLife({ quiet = false }: { /** 말풍선 없이 걷기만(광장 안 — 진짜 접속자의 말로 보이지 않게) */ quiet?: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null), says = useRef<HTMLSpanElement>(null); const { language } = useI18n()
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stop = () => {}, off = false
    Promise.all([load('/photos/home/plaza-empty.webp'), load('/photos/home/plaza-people.webp')]).then(([e, s]) => { if (!off && cv.current) stop = start(cv.current, quiet ? null : says.current, e, s, pcText(language)) }).catch(() => {})
    return () => { off = true; stop() }
  }, [language, quiet])
  return <><canvas ref={cv} aria-hidden="true" />{!quiet && <span ref={says} className="pc-says" aria-hidden="true" />}</>
}
