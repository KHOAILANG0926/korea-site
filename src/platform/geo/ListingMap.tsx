import { Suspense, useEffect, useState } from 'react'
import { lazyRetry } from '../ui/lazyRetry'
import { loadKakao } from './kakao'
import KakaoListingMap from './KakaoListingMap'
import type { MapProps } from './mapPins'

const OsmListingMap = lazyRetry(() => import('./OsmListingMap'))

/** 목록 위 지도: 카카오, 못 쓰면(열쇠 없음·불러오기 실패·한국 밖) 기존 OpenStreetMap. */
export default function ListingMap(p: MapProps) {
  const [maps, setMaps] = useState<unknown>(undefined)
  useEffect(() => { let on = true; void loadKakao().then((m) => { if (on) setMaps(() => m) }); return () => { on = false } }, [])
  if (maps === undefined) return <div className="lb-map" />
  if (maps && (p.country ?? 'KR') === 'KR') return <KakaoListingMap {...p} maps={maps} />
  return <Suspense fallback={<div className="lb-map" />}><OsmListingMap {...p} /></Suspense>
}
