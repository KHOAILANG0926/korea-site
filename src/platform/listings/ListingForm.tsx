import { useState } from 'react'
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
import { PHOTO_MAX, roomPriceText } from './roomInfo'
import './jobMessages'

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default function ListingForm({ kinds, basePath }: { kinds: ListingKind[]; basePath: string }) {
  const { t, country, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const kindOf = useKindDef()
  const k0 = new URLSearchParams(window.location.search).get('kind') as ListingKind // 메인·목록에서 고른 종류
  const [f, setF] = useState({ kind: kinds.includes(k0) ? k0 : kinds[0], title: '', desc: '', price: '', city: '' }); const [attrs, setAttrs] = useState<Record<string, string>>({}); const [file, setFile] = useState<File | null>(null); const [files, setFiles] = useState<File[]>([])
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [address, setAddress] = useState(''); const [coord, setCoord] = useState<Coord | null>(null); const [until, setUntil] = useState(''); const [always, setAlways] = useState(false)
  const find = async () => { setMsg(''); setCoord(null); try { setCoord(await repo.geocode!(address)) } catch (e) { setMsg(t((e as { code?: string })?.code === 'not_found' ? 'geo.notFound' : (e as { code?: string })?.code === 'unsupported' ? 'geo.off' : errorKey(e))) } }
  const pick = (f2: File | null) => { setMsg(''); if (f2) { try { validateImage(f2) } catch (e) { setMsg(t(errorKey(e))); setFile(null); return } } setFile(f2) }
  // 생활(방·중고·상점)은 사진 여러 장(당근·다방 방식, 첫 장이 대표). 맞지 않는 파일은 빼고 안내한다
  const addPhotos = (list: FileList | null) => { setMsg(''); const ok: File[] = []; for (const x of Array.from(list ?? [])) { try { validateImage(x); ok.push(x) } catch (e) { setMsg(t(errorKey(e))) } } setFiles((cur) => [...cur, ...ok].slice(0, PHOTO_MAX)) }
  const submit = async () => {
    if (!f.title.trim() || busy) return
    const zalo = (attrs.zalo ?? '').trim(); const kakao = (attrs.kakao ?? '').trim()
    if (zalo && !zaloLink(zalo)) { setMsg(t('ct.zaloBad')); return }
    if (kakao && !kakaoLink(kakao)) { setMsg(t('ct.kakaoBad')); return }
    setBusy(true)
    try {
      const urls: string[] = []; for (const x of job ? (file ? [file] : []) : files) urls.push(await repo.uploadImage(x))
      const imageUrl = urls[0] ?? null
      const fields = kindOf(f.kind)?.fields ?? []; const clean = Object.fromEntries(fields.flatMap((x) => (attrs[x.key]?.trim() ? [[x.key, x.type === 'number' ? Number(attrs[x.key]) : attrs[x.key].trim()]] : [])))
      const price = f.kind === 'room' ? roomPriceText({ attrs: clean, price: f.price }, (k) => (k === 'jeonse' ? '전세' : '월세')) : f.price // 방 가격 글은 한국 표기 한 줄(월세 300/35)
      const l = await repo.createListing({ ...f, price, country, attrs: { ...clean, ...(urls.length > 1 && { images: urls }), ...(zalo && { zalo }), ...(kakao && { kakao }) }, imageUrl, address, lat: coord?.lat ?? null, lng: coord?.lng ?? null, ...(kindOf(f.kind)?.apply ? (always ? { alwaysOpen: true } : { expiresAt: endOfDay(until) }) : {}) }); nav(`/${basePath}/${l.id}`)
    } catch (e) { setMsg(t(errorKey(e))) } finally { setBusy(false) }
  }
  const job = !!kindOf(f.kind)?.apply
  const title = <label className="pf-wide">{t('common.title')}<input data-testid="post-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
  const desc = <label className="pf-wide">{t('common.desc')}<textarea data-testid="post-desc" value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></label>
  const price = (k: string) => <label>{t(k as TextKey)}<input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
  // 한국 등록물의 지역은 목록의 지역 고르기와 같은 이름으로 고른다(직접 쓰면 지역으로 걸러지지 않음)
  const city = country === 'KR'
    ? <label>{t('common.city')}<select data-testid="post-city" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}><option value="">-</option>{KR_REGIONS.map((c) => <option key={c} value={c}>{krText(c, language)}</option>)}</select></label>
    : <label>{t('common.city')}<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
  const place = <><label>{t('geo.address')}<input data-testid="post-address" value={address} onChange={(e) => { setAddress(e.target.value); setCoord(null) }} /></label>
    {repo.geocode && address.trim().length >= 3 && <p className="pf-wide"><button type="button" data-testid="geo-find" onClick={() => void find()}>{t('geo.find')}</button> {coord && <span data-testid="geo-ok" className="muted">✔ {t('geo.found')}</span>}</p>}</>
  const attr = (key: string) => { const x = kindOf(f.kind)?.fields?.find((y) => y.key === key); return x && <label key={x.key}>{t(x.labelKey)}{x.type === 'select'
    ? <select data-testid={`post-attr-${x.key}`} value={attrs[x.key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [x.key]: e.target.value })}><option value="">-</option>{x.options?.map((o) => <option key={o} value={o}>{t(`${x.labelKey}.${o}`)}</option>)}</select>
    : <input type={x.type === 'number' ? 'number' : 'text'} min={x.type === 'number' ? 0 : undefined} data-testid={`post-attr-${x.key}`} value={attrs[x.key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [x.key]: e.target.value })} />}</label> }
  // 모집 기간: 날짜 / 상시 채용 / 둘 다 비우면 '마감일 미기재'(임의로 채우지 않음)
  const until_ = <><label>{t('expiry.field')}<input type="date" data-testid="post-expiry" value={always ? '' : until} disabled={always} min={ymd(new Date())} onChange={(e) => setUntil(e.target.value)} /></label>
    <label className="pf-check"><input type="checkbox" data-testid="post-always" checked={always} onChange={(e) => setAlways(e.target.checked)} /> {t('expiry.alwaysField')}</label></>
  const line = (key: 'zalo' | 'kakao') => <label>{t(`ct.${key}Field`)}<input data-testid={`post-${key}`} placeholder={key === 'zalo' ? '010-1234-5678' : 'ID · link'} value={attrs[key] ?? ''} onChange={(e) => setAttrs({ ...attrs, [key]: e.target.value })} /></label>
  const contact = <>{line('zalo')}{line('kakao')}<small className="muted pf-wide">{t('ct.note')}</small></>
  const image = <><label className="pf-wide pf-file1">{t('listing.image')}<input type="file" accept="image/*" data-testid="post-image" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
    {file && <img src={URL.createObjectURL(file)} alt="" data-testid="post-image-preview" style={{ maxWidth: '100%', maxHeight: 90, borderRadius: 8 }} />}</>
  const photos = <div className="pf-wide"><span style={{ fontSize: 13 }}>{t('living.photos' as TextKey, { n: PHOTO_MAX })}</span>
    <div className="pf-photos">
      {files.length < PHOTO_MAX && <label className="pf-add">+ {t('listing.image')}<input type="file" accept="image/*" multiple data-testid="post-image" onChange={(e) => { addPhotos(e.target.files); e.target.value = '' }} /></label>}
      {files.map((x, i) => <div key={`${x.name}-${x.size}-${i}`}><img src={URL.createObjectURL(x)} alt="" data-testid="post-image-preview" />{i === 0 && files.length > 1 && <span className="pf-cover">1</span>}<button type="button" aria-label={t('living.photoDel' as TextKey)} onClick={() => setFiles(files.filter((_, j) => j !== i))}>✕</button></div>)}
    </div></div>
  const room = f.kind === 'room'
  return (
    <Gate>
      <section className="pf-post">
        <form className="card pf-form" onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <div className="pf-head"><h2>{t('listing.new')}</h2>{kinds.length > 1 && <select aria-label={t('post.kind')} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ListingKind })} data-testid="post-kind">
            {kinds.map((k) => <option key={k} value={k}>{t(kindOf(k)?.labelKey ?? k)}</option>)}</select>}</div>
          {/* 한 화면에 다 보이게 묶음 제목 없이 두 칸씩, 칸이 많은 일자리는 PC에서 세 칸(대표 2026-12-24). 순서는 상세와 같다(근무조건 → 모집조건 → 지역 → 연락 → 설명) */}
          {title}
          <div className={`pf-group${job ? ' pf-group--job' : ''}`}>
            {job ? <>{['wage', 'wageUnit', 'employ', 'hours', 'dorm'].map(attr)}{price('jobd.payNote')}{['visa', 'korean'].map(attr)}{until_}</> : room ? <>{city}{place}{kindOf(f.kind)?.fields?.map((x) => attr(x.key))}</> : <>{price('listing.price')}{kindOf(f.kind)?.fields?.map((x) => attr(x.key))}</>}
            {!room && <>{city}{place}</>}{contact}{desc}{job ? image : photos}
          </div>
          <button className="btn pf-submit" data-testid="post-submit" disabled={busy}>{t('common.register')}</button>
        </form>
        {msg && <p className="muted">{msg}</p>}
      </section>
    </Gate>
  )
}
