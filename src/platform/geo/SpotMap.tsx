/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react'
import { mapEmbedUrl, type Coord } from './geo'
import { loadKakao } from './kakao'
import type { PinPlan } from './mapPlan'
import { pinElement } from './mapPins'

const NEAR_M = 250 // '역 근처' 원의 반지름(가게가 이 안에 있다는 뜻은 아님 — 안내 글을 같이 보인다)

/** 상세 지도: 가게 위치는 핀, 역 이름만 있는 글은 역 둘레 점선 원(near = 원 위 글자). 카카오를 못 쓰면 핀은 Google 지도, 원은 OpenStreetMap으로 대신한다. */
export default function SpotMap({ c, title, near }: { c: Coord; title: string; near?: string }) {
  const el = useRef<HTMLDivElement>(null); const [embed, setEmbed] = useState(false)
  useEffect(() => {
    let on = true; let off = () => {}
    void loadKakao().then(async (k: any) => {
      if (!on || !el.current) return
      const label = () => { const s = document.createElement('span'); s.className = 'lm-label'; s.textContent = near ?? ''; return s }
      if (k) {
        const at = new k.LatLng(c.lat, c.lng); const m = new k.Map(el.current, { center: at, level: near ? 4 : 3 }); m.setZoomable(false)
        if (!near) { new k.CustomOverlay({ position: at, content: pinElement({ kind: 'pin', key: 'one', at: c, items: [{ id: '', title }] } as PinPlan).node, yAnchor: 1 }).setMap(m); return }
        new k.Circle({ center: at, radius: NEAR_M, strokeWeight: 2, strokeColor: '#1565c0', strokeOpacity: 1, strokeStyle: 'dash', fillColor: '#1565c0', fillOpacity: 0.14 }).setMap(m)
        new k.CustomOverlay({ position: at, content: label(), yAnchor: 0.5 }).setMap(m); return
      }
      if (!near) { setEmbed(true); return }
      const [L] = await Promise.all([import('leaflet').then((x) => x.default), import('leaflet/dist/leaflet.css')]); if (!on || !el.current) return
      const m = L.map(el.current, { zoomControl: false, scrollWheelZoom: false }).setView([c.lat, c.lng], 15); off = () => m.remove()
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m)
      L.circle([c.lat, c.lng], { radius: NEAR_M, color: '#1565c0', weight: 2, dashArray: '5 5', fillOpacity: 0.14 }).addTo(m)
      L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'lm-label-wrap', html: label(), iconSize: [0, 0] }) }).addTo(m)
    })
    return () => { on = false; off() }
  }, [c.lat, c.lng, near]) // eslint-disable-line react-hooks/exhaustive-deps
  if (embed) return <iframe className="jd-map" data-testid="detail-map" title={title} src={mapEmbedUrl(c)} loading="lazy" />
  return <div ref={el} className="jd-map" data-testid="detail-map" data-near={near ? 'yes' : undefined} />
}
