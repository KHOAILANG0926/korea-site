import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Listing } from '../data/types'

/** 목록 위 기본 지도(OpenStreetMap 타일, 키 불필요). 좌표가 확인된 등록물만 핀을 찍는다(대략 위치로 대신하지 않음). */
export default function ListingMap({ items, onPick }: { items: Listing[]; onPick: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null)
  useEffect(() => {
    if (!el.current || map.current) return
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([36.5, 127.8], 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => { map.current?.remove(); map.current = null }
  }, [])
  useEffect(() => {
    const m = map.current; const g = layer.current; if (!m || !g) return
    g.clearLayers(); const pts: L.LatLngTuple[] = []
    for (const l of items) {
      if (typeof l.lat !== 'number' || typeof l.lng !== 'number') continue
      pts.push([l.lat, l.lng])
      L.circleMarker([l.lat, l.lng], { radius: 9, color: '#fff', weight: 2, fillColor: '#2e7d32', fillOpacity: 1 }).bindTooltip(l.title).on('click', () => onPick(l.id)).addTo(g)
    }
    if (pts.length) m.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 15 })
  }, [items, onPick])
  return <div ref={el} className="lb-map" data-testid="listing-map" />
}
