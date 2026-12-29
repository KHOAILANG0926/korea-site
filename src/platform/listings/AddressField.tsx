import { useEffect, useRef, useState } from 'react'
import { useRepo } from '../data/provider'
import type { AddressHit } from '../data/repo'
import type { Coord } from '../geo/geo'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'

export interface AddressValue { address: string; coord: Coord | null; picked: boolean; detail: string }
export const NO_ADDRESS: AddressValue = { address: '', coord: null, picked: false, detail: '' }
/** 저장할 주소: 고른 건물 주소 뒤에 상세주소(층·호수)를 쉼표로 붙인다(위치 찾기는 쉼표 앞 건물 주소만 쓴다). */
export const fullAddress = (v: AddressValue) => [v.address.trim(), v.picked ? v.detail.trim() : ''].filter(Boolean).join(', ')

/** 주소 칸(대표 2026-12-29): 동·번지나 도로명·번호만 치면 전체 주소가 목록으로 나오고, 고르면 지역·위치까지 채워진 뒤 상세주소만 쓴다.
    목록에 없거나 서버에 열쇠가 없으면 예전처럼 직접 쓰고 '위치 찾기'로 확인한다. */
export default function AddressField({ value, onChange, onRegion, korea, onError }: { value: AddressValue; onChange: (v: AddressValue) => void; onRegion: (name: string) => void; korea: boolean; onError: (m: string) => void }) {
  const { t } = useI18n(); const repo = useRepo()
  const [hits, setHits] = useState<AddressHit[]>([])
  const q = value.address.trim(); const ask = korea && !!repo.suggestAddress && !value.picked && q.length >= 3
  useEffect(() => {
    if (!ask) { setHits([]); return }
    let live = true
    const h = setTimeout(() => { repo.suggestAddress!(q).then((x) => { if (live) setHits(x) }).catch(() => { if (live) setHits([]) }) }, 300)
    return () => { live = false; clearTimeout(h) }
  }, [ask, q, repo])
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => { list.current?.scrollIntoView({ block: 'nearest' }) }, [hits]) // 휴대폰: 아래 메뉴·자판에 가리지 않게
  const find = async () => {
    onError('')
    try { onChange({ ...value, coord: await repo.geocode!(value.address) }) } catch (e) { const c = (e as { code?: string })?.code; onError(t(c === 'not_found' ? 'geo.notFound' : c === 'unsupported' ? 'geo.off' : errorKey(e))) }
  }
  const pick = (h: AddressHit) => { setHits([]); onError(''); onRegion(h.region); onChange({ address: h.road || h.jibun, coord: { lat: h.lat, lng: h.lng }, picked: true, detail: value.detail }) }
  return <>
    <div className="pf-wide pf-addr">
      <label>{t('geo.address')}<input data-testid="post-address" autoComplete="off" placeholder={korea ? t('geo.hint') : undefined} value={value.address} onChange={(e) => onChange({ ...value, address: e.target.value, coord: null, picked: false })} /></label>
      {ask && hits.length > 0 && <ul ref={list} data-testid="addr-list">{hits.map((h) => <li key={`${h.road}|${h.jibun}`}><button type="button" data-testid="addr-hit" onClick={() => pick(h)}><b>{h.road || h.jibun}</b>{h.building && <> {h.building}</>}{h.road && h.jibun && <small>{h.jibun}</small>}</button></li>)}</ul>}
    </div>
    {value.picked && <label className="pf-wide">{t('geo.detail')}<input data-testid="post-address-detail" autoComplete="off" autoFocus placeholder={t('geo.detailHint')} value={value.detail} onChange={(e) => onChange({ ...value, detail: e.target.value })} /></label>}
    {repo.geocode && q.length >= 3 && !(ask && hits.length > 0) && <p className="pf-wide">{!value.picked && <button type="button" data-testid="geo-find" onClick={() => void find()}>{t('geo.find')}</button>} {value.coord && <span data-testid="geo-ok" className="muted">✔ {t('geo.found')}</span>}</p>}
  </>
}
