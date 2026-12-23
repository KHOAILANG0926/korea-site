/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef } from 'react'
import { validCoord } from './geo'
import { mapViewOf, pinPlan, type PinPlan } from './mapPlan'
import { pinElement, popElement, type MapProps } from './mapPins'

/** 목록 위 지도(카카오). 핀 묶기·첫 화면 범위·지역 맞춤은 기존 지도와 같은 계획(mapPlan.ts)을 쓴다. */
export default function KakaoListingMap({ maps, items, onPick, country = 'KR', focus = '' }: MapProps & { maps: any }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<any>(null); const shown = useRef<any[]>([]); const data = useRef(items); data.current = items; const pick = useRef(onPick); pick.current = onPick
  const pos = (c: { lat: number; lng: number }) => new maps.LatLng(c.lat, c.lng)
  const fit = (pts: { lat: number; lng: number }[]) => { const b = new maps.LatLngBounds(); pts.forEach((p) => b.extend(pos(p))); map.current.setBounds(b, 40, 40, 40, 40) }
  const country0 = () => { const [[s, w], [n, e]] = mapViewOf(country); const b = new maps.LatLngBounds(); b.extend(pos({ lat: s, lng: w })); b.extend(pos({ lat: n, lng: e })); map.current.setBounds(b, 4, 4, 4, 4) }
  const draw = () => {
    const m = map.current; if (!m) return
    shown.current.forEach((o) => o.setMap(null)); shown.current = []
    const proj = m.getProjection()
    const add = (at: { lat: number; lng: number }, content: HTMLElement, y: number, z = 1) => { const o = new maps.CustomOverlay({ position: pos(at), content, yAnchor: y, zIndex: z, clickable: true }); o.setMap(m); shown.current.push(o); return o }
    const click = (p: PinPlan) => {
      const pts = p.items as { lat: number; lng: number }[]
      if (p.kind === 'cluster') { fit(pts); return }
      if (p.items.length === 1) { pick.current(p.items[0].id); return }
      const o = add(p.at, popElement(p.items, (id) => pick.current(id), () => o.setMap(null)), 1.25, 9)
    }
    for (const p of pinPlan(data.current, (c) => proj.containerPointFromCoords(pos(c)))) { const { node, bottom } = pinElement(p, () => click(p)); add(p.at, node, bottom ? 1 : 0.5) }
  }
  const redraw = useRef(draw); redraw.current = draw
  useEffect(() => {
    if (!el.current || map.current) return
    map.current = new maps.Map(el.current, { center: pos({ lat: 36.3, lng: 127.8 }), level: 13 }); country0(); map.current.setMaxLevel(map.current.getLevel())
    maps.event.addListener(map.current, 'zoom_changed', () => redraw.current()); redraw.current()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { redraw.current() }, [items])
  const located = items.filter((i) => validCoord(i.lat, i.lng)) as { id: string; lat: number; lng: number }[]
  const focusKey = focus ? `${focus}|${located.map((i) => i.id).join()}` : ''; const first = useRef(true)
  useEffect(() => { if (first.current && !focus) { first.current = false; return } first.current = false; if (!map.current) return; if (!focus) country0(); else if (located.length) fit(located); redraw.current() }, [focusKey]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="lb-map" data-testid="listing-map" data-map="kakao" />
}
