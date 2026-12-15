import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Listing } from '../data/types'
import { useI18n } from '../i18n'
import { MAP_HOME, MAP_HOME_ZOOM, requestPosition, validCoord, type Coord } from './geo'

/** 목록·상세 지도(OpenStreetMap 타일, 키 불필요). 좌표가 확인된 등록물만 핀을 찍는다(대략 위치로 대신하지 않음).
 *  손가락·마우스로 확대·이동, ＋/− 버튼, 내 위치, 전체 화면. 목록은 경복궁 앞에서 시작하고(center 없음), 상세는 그 공고 위치(center)에서 시작한다. */
export default function ListingMap({ items, onPick, center, testid = 'listing-map' }: { items: Listing[]; onPick?: (id: string) => void; center?: Coord; testid?: string }) {
  const { t } = useI18n()
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null); const layer = useRef<L.LayerGroup | null>(null); const meDot = useRef<L.CircleMarker | null>(null)
  const [full, setFull] = useState(false); const [msg, setMsg] = useState('')
  useEffect(() => {
    if (!el.current || map.current) return
    map.current = L.map(el.current, { zoomControl: false, attributionControl: true }).setView(center ? [center.lat, center.lng] : [MAP_HOME.lat, MAP_HOME.lng], center ? 16 : MAP_HOME_ZOOM)
    L.control.zoom({ position: 'bottomright' }).addTo(map.current)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => { map.current?.remove(); map.current = null }
  }, [])
  useEffect(() => {
    const g = layer.current; if (!g) return
    g.clearLayers()
    for (const l of items) {
      if (!validCoord(l.lat, l.lng)) continue
      const m = L.circleMarker([l.lat as number, l.lng as number], { radius: 9, color: '#fff', weight: 2, fillColor: '#2e7d32', fillOpacity: 1 }).bindTooltip(l.title)
      if (onPick) m.on('click', () => onPick(l.id))
      m.addTo(g)
    }
  }, [items, onPick])
  // 전체 화면을 켜고 끄면 지도 크기를 다시 잰다(안 하면 타일이 반만 그려짐). Esc로 닫는다.
  useEffect(() => {
    map.current?.invalidateSize(); if (!full) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc)
  }, [full])
  const locate = () => requestPosition(typeof navigator !== 'undefined' ? navigator.geolocation : undefined, (c) => {
    const m = map.current; if (!m) return; setMsg('')
    meDot.current?.remove(); meDot.current = L.circleMarker([c.lat, c.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#1e88e5', fillOpacity: 1 }).addTo(m)
    m.setView([c.lat, c.lng], Math.max(m.getZoom(), 14))
  }, () => setMsg(t('geo.denied')))
  return (
    <div className={`lb-mapbox${full ? ' lb-mapbox--full' : ''}`} data-testid={`${testid}-box`}>
      <div ref={el} className="lb-map" data-testid={testid} />
      <div className="lb-mapbtns">
        <button type="button" className="lb-mapbtn" data-testid={`${testid}-me`} aria-label={t('geo.myLocation')} title={t('geo.myLocation')} onClick={locate}>◎</button>
        <button type="button" className="lb-mapbtn" data-testid={`${testid}-full`} aria-label={t(full ? 'geo.fullClose' : 'geo.full')} title={t(full ? 'geo.fullClose' : 'geo.full')} onClick={() => setFull((v) => !v)}>{full ? '✕' : '⛶'}</button>
      </div>
      {msg && <p className="lb-mapmsg" role="status">{msg}</p>}
    </div>
  )
}
