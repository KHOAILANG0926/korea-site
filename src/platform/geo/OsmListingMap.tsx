import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { validCoord } from './geo'
import { mapViewOf, pinPlan, type MapItem, type PinPlan } from './mapPlan'
import { pinElement, popElement, type MapProps } from './mapPins'

const pinIcon = (p: PinPlan) => { const { node, bottom } = pinElement(p); return L.divIcon({ className: 'lm-pin-wrap', html: node, iconSize: bottom ? [26, 38] : [34, 34], iconAnchor: bottom ? [13, 38] : [17, 17] }) }

/** 목록 위 지도 — 카카오를 못 쓸 때 대신 쓰는 지도(OpenStreetMap 타일, 키 불필요). 빨간 점(핀)만 찍고, 가까운 핀은 숫자로 묶는다(mapPlan.ts).
 *  첫 화면은 나라 범위로 고정하고(핀 위치에 맞춰 넓히지 않음), 그보다 더 줄이지 못하게 막는다. 지역을 고르면 그 지역 공고로 맞춘다. */
export default function OsmListingMap({ items, onPick, country = 'KR', focus = '' }: MapProps) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null)
  const data = useRef<MapItem[]>([]); const pick = useRef(onPick); pick.current = onPick
  const draw = useRef<() => void>(() => {})
  draw.current = () => {
    const m = map.current; const g = layer.current; if (!m || !g) return
    g.clearLayers()
    const fit = (ids: string[], minZoom: number) => {
      const pts = data.current.filter((i) => ids.includes(i.id)).map((i) => [i.lat, i.lng] as L.LatLngTuple); if (!pts.length) return
      const b = L.latLngBounds(pts); const mid = L.latLng(pts.reduce((a, x) => a + x[0], 0) / pts.length, pts.reduce((a, x) => a + x[1], 0) / pts.length); m.flyTo(mid, Math.min(15, Math.max(minZoom, m.getBoundsZoom(b, false, L.point(40, 40)))), { duration: 0.4 })
    }
    for (const p of pinPlan(data.current, (c) => m.project([c.lat, c.lng]))) {
      if (p.kind === 'cluster') { L.marker([p.at.lat, p.at.lng], { icon: pinIcon(p), title: String(p.count) }).on('click', () => fit(p.items.map((i) => i.id), m.getZoom() + 1.5)).addTo(g); continue }
      const mk = L.marker([p.at.lat, p.at.lng], { icon: pinIcon(p), title: p.items[0].title })
      if (p.items.length === 1) mk.on('click', () => pick.current(p.items[0].id))
      else mk.bindPopup(popElement(p.items, (id) => pick.current(id)), { maxWidth: 260 })
      mk.addTo(g)
    }
  }
  useEffect(() => {
    if (!el.current || map.current) return
    const view = L.latLngBounds(mapViewOf(country))
    const m = L.map(el.current, { zoomSnap: 0.25, zoomDelta: 0.5, zoomControl: false, attributionControl: true, maxBounds: view.pad(0.35), maxBoundsViscosity: 0.8 })
    map.current = m
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    m.fitBounds(view, { padding: [6, 6] }); m.setMinZoom(m.getZoom())
    m.on('zoomend', () => draw.current())
    return () => { m.remove(); map.current = null }
  }, [country])
  useEffect(() => { data.current = items; draw.current() }, [items])
  // 지역을 고르면 그 지역 공고 범위로(공고를 받은 뒤 맞춤), 지우면 나라 첫 화면으로.
  const located = items.filter((i) => validCoord(i.lat, i.lng))
  const focusKey = focus ? `${focus}|${located.map((i) => i.id).join()}` : ''
  useEffect(() => {
    const m = map.current; if (!m) return
    if (!focus) { m.fitBounds(L.latLngBounds(mapViewOf(country)), { padding: [6, 6] }); return }
    if (located.length) m.fitBounds(L.latLngBounds(located.map((i) => [i.lat as number, i.lng as number])), { padding: [30, 30], maxZoom: 13 })
  }, [focusKey, country]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="lb-map" data-testid="listing-map" />
}
