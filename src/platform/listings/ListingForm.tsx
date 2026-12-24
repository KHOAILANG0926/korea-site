import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { validateImage } from '../data/files'
import { useRepo } from '../data/provider'
import type { Coord } from '../geo/geo'
import { useKindDef } from '../blocks'
import type { ListingKind } from '../data/types'
import { useI18n, type TextKey } from '../i18n'
import { krText } from './krTerms'
import { KR_REGIONS } from './regions'
import Gate from '../ui/Gate'
import { endOfDay } from './Applications'
import { errorKey } from '../ui/errorText'
import { kakaoLink, zaloLink } from './contacts'
import './jobMessages'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function ListingForm({ kinds, basePath }: { kinds: ListingKind[]; basePath: string }) {
  const { t, country, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const kindOf = useKindDef()
  const k0 = new URLSearchParams(window.location.search).get('kind') as ListingKind // 메인·목록에서 고른 종류
  const [f, setF] = useState({ kind: kinds.includes(k0) ? k0 : kinds[0], title: '', desc: '', price: '', city: '' }); const [attrs, setAttrs] = useState<Record<string, string>>({}); const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [address, setAddress] = useState(''); const [coord, setCoord] = useState<Coord | null>(null); const [until, setUntil] = useState(''); const [always, setAlways] = useState(false)
  const find = async () => { setMsg(''); setCoord(null); try { setCoord(await repo.geocode!(address)) } catch (e) { setMsg(t((e as { code?: string })?.code === 'not_found' ? 'geo.notFound' : (e as { code?: string })?.code === 'unsupported' ? 'geo.off' : errorKey(e))) } }
  const pick = (f2: File | null) => { setMsg(''); if (f2) { try { validateImage(f2) } catch (e) { setMsg(t(errorKey(e))); setFile(null); return } } setFile(f2) }
  const submit = async () => {
    if (!f.title.trim() || busy) return
    const zalo = (attrs.zalo ?? '').trim(); const kakao = (attrs.kakao ?? '').trim()
    if (zalo && !zaloLink(zalo)) { setMsg(t('ct.zaloBad')); return }
    if (kakao && !kakaoLink(kakao)) { setMsg(t('ct.kakaoBad')); return }
    setBusy(true)
    try {
      const imageUrl = file ? await repo.uploadImage(file) : null
      const fields = kindOf(f.kind)?.fields ?? []; const clean = Object.fromEntries(fields.flatMap((x) => (attrs[x.key]?.trim() ? [[x.key, x.type === 'number' ? Number(attrs[x.key]) : attrs[x.key].trim()]] : [])))
      const l = await repo.createListing({ ...f, country, attrs: { ...clean, ...(zalo && { zalo }), ...(kakao && { kakao }) }, imageUrl, address, lat: coord?.lat ?? null, lng: coord?.lng ?? null, ...(kindOf(f.kind)?.apply ? (always ? { alwaysOpen: true } : { expiresAt: endOfDay(until) }) : {}) }); nav(`/${basePath}/${l.id}`)
    } catch (e) { setMsg(t(errorKey(e))) } finally { setBusy(false) }
  }
  const job = !!kindOf(f.kind)?.apply
  const group = (k: string, body: ReactNode, wide = false) => <fieldset className={`pf-group${wide ? ' pf-group--wide' : ''}`}><legend>{t(k as TextKey)}</legend>{body}</fieldset>
  const title = <label>{t('common.title')}<input data-testid="post-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
  const desc = <label>{t('common.desc')}<textarea data-testid="post-desc" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></label>
  const price = (k: string) => <label>{t(k as TextKey)}<input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
  // 한국 등록물의 지역은 목록의 지역 고르기와 같은 이름으로 고른다(직접 쓰면 지역으로 걸러지지 않음)
  const city = country === 'KR'
    ? <label>{t('common.city')}<select data-testid="post-city" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">-</option>{KR_REGIONS.map((c) => <option key={c} value={c}>{krText(c, language)}</option>)}</select></label>
    : <label>{t('common.city')}<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
  const place = <><label>{t('geo.address')}<input data-testid="post-address" value={address} onChange={(e) => { setAddress(e.target.value); setCoord(null) }} /></label>
    {repo.geocode && address.trim().length >= 3 && <p><button type="button" data-testid="geo-find" onClick={() => void find()}>{t('geo.find')}</button> {coord && <span data-testid="geo-ok" className="muted">✔ {t('geo.found')}</span>}</p>}</>
  const attr = (key: string) => { const x = kindOf(f.kind)?.fields?.find((y) => y.key === key); return x && <label key={x.key}>{t(x.labelKey)}{x.type === 'select'
    ? <select data-testid={`post-attr-${x.key}`} value={attrs[x.key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [x.key]: e.target.value })}><option value="">-</option>{x.options?.map((o) => <option key={o} value={o}>{t(`${x.labelKey}.${o}`)}</option>)}</select>
    : <input type={x.type === 'number' ? 'number' : 'text'} min={x.type === 'number' ? 0 : undefined} data-testid={`post-attr-${x.key}`} value={attrs[x.key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [x.key]: e.target.value })} />}</label> }
  // 모집 기간: 날짜 / 상시 채용 / 둘 다 비우면 '마감일 미기재'(임의로 채우지 않음)
  const until_ = <><label>{t('expiry.field')}<input type="date" data-testid="post-expiry" value={always ? '' : until} disabled={always} min={ymd(new Date())} onChange={(e) => setUntil(e.target.value)} /></label>
    <label className="pf-check"><input type="checkbox" data-testid="post-always" checked={always} onChange={(e) => setAlways(e.target.checked)} /> {t('expiry.alwaysField')}</label></>
  const line = (key: 'zalo' | 'kakao') => <label>{t(`ct.${key}Field`)}<input data-testid={`post-${key}`} value={attrs[key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [key]: e.target.value })} /></label>
  const contact = group('ct.title', <>{line('zalo')}{line('kakao')}<small className="muted">{t('ct.note')}</small></>)
  const image = <><label>{t('listing.image')}<input type="file" accept="image/*" data-testid="post-image" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
    {file && <img src={URL.createObjectURL(file)} alt="" data-testid="post-image-preview" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 8 }} />}</>
  return (
    <Gate>
      <section>
        <h2>{t('listing.new')}</h2>
        <form className="card pf-form" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          {kinds.length > 1 && <label>{t('post.kind')}<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ListingKind })} data-testid="post-kind">
            {kinds.map((k) => <option key={k} value={k}>{t(kindOf(k)?.labelKey ?? k)}</option>)}</select></label>}
          {/* 일자리는 상세와 같은 순서(기본 → 근무조건 → 모집조건 → 근무지역 → 상세요강)로 묶고, 생활도 상세와 같은 순서(기본 정보 → 위치 → 설명) */}
          {job ? <>
            {title}{group('jobd.cond', <>{['wage', 'wageUnit', 'employ', 'hours', 'dorm'].map(attr)}{price('jobd.payNote')}</>)}
            {group('jobd.recruit', <>{['visa', 'korean'].map(attr)}{until_}</>)}
            {group('jobd.place', <>{city}{place}</>)}
            {contact}
            {group('jobd.desc', <>{desc}{image}</>, true)}
          </> : <>
            {title}{group('listing.info', <>{price('listing.price')}{kindOf(f.kind)?.fields?.map((x) => attr(x.key))}</>)}
            {group('listing.place', <>{city}{place}</>)}
            {contact}
            {group('listing.about', <>{desc}{image}</>, true)}
          </>}
          <button className="btn pf-submit" data-testid="post-submit" disabled={busy}>{t('common.register')}</button>
        </form>
        {msg && <p className="muted">{msg}</p>}
      </section>
    </Gate>
  )
}
