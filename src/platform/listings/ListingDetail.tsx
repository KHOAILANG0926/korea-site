import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { openChat } from '../chat/openChat'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useKindDef, useListingImage } from '../blocks'
import { useFavorites } from './useFavorites'
import { listingRef } from './ref'
import { directionsUrl, mapEmbedUrl, validCoord } from '../geo/geo'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'
import { WageText, useRates } from './WageText'
import { WAGE_KEYS } from './wage'
import { ApplyBox, ExpiryLine } from './Applications'
import { EligTags } from './EligTags'
import './jobMessages'

/** 등록물 상세: 대화하기·관심·신고. 일자리·생활이 같은 화면을 쓴다. */
export default function ListingDetail({ basePath }: { basePath: string }) {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const kindOf = useKindDef(); const imageOf = useListingImage(); const fav = useFavorites()
  const [msg, setMsg] = useState(''); const rates = useRates()
  const [tr, setTr] = useState<{ title: string; desc: string } | null>(null); const [showTr, setShowTr] = useState(false); const [trBusy, setTrBusy] = useState(false)
  const l = useAsync((r) => r.listing(id), [id]); const owner = useAsync(async (r) => (l.data ? r.member(l.data.ownerId) : null), [l.data?.ownerId])
  if (l.loading) return <p className="muted">{t('common.loading')}</p>
  if (!l.data) return <p className="muted" data-testid="not-found">{t('common.notFound')}</p>
  const x = l.data; const kind = kindOf(x.kind); const mine = me?.id === x.ownerId
  const act = (fn: () => Promise<unknown>) => fn().catch((e) => setMsg(t(errorKey(e))))
  // 제목·설명 번역: 내 표시 언어로. 같은 글의 번역은 서버가 저장해 두고 다시 쓴다(AI 반복 호출 없음).
  const translate = async () => {
    if (showTr) { setShowTr(false); return }
    if (tr) { setShowTr(true); return }
    if (!repo.translateListing) { setMsg(t('common.translateOff')); return }
    setTrBusy(true); setMsg('')
    try { setTr(await repo.translateListing(x.id, language)); setShowTr(true) }
    catch (e) { const m = String((e as Error)?.message ?? ''); setMsg(t(m.endsWith('budget_exhausted') ? 'common.translatePaused' : (e as { code?: string })?.code === 'unsupported' ? 'common.translateOff' : errorKey(e))) } finally { setTrBusy(false) }
  }
  const title = showTr && tr ? tr.title : x.title; const desc = showTr && tr ? tr.desc : x.desc
  return (
    <section data-testid="listing-detail">
      <Link to={`/${basePath}`}>← {t('common.back')}</Link>
      {imageOf(x) && <img className={`ld-photo${x.imageUrl ? '' : ' cover'}`} src={imageOf(x)!} alt="" data-testid="detail-photo" />}
      <h2 data-testid="detail-title">{title}</h2>
      <p className="muted">{t(kind?.labelKey ?? x.kind)} · {x.city}{x.price ? ` · ${x.price}` : ''}</p>
      <p><EligTags l={x} visa={!kind?.fields?.some((f) => f.key === 'visa')} testid="detail-elig" /></p>
      {kind?.fields?.some((f) => f.key === 'wage') && <p data-testid="detail-wage"><WageText l={x} rates={rates} detail text={x.price} /></p>}
      {kind?.fields?.filter((f) => !WAGE_KEYS.includes(f.key)).map((f) => (x.attrs[f.key] ?? '') !== '' && <p key={f.key} data-testid="detail-attr"><b>{t(f.labelKey)}</b> {f.type === 'select' ? t(`${f.labelKey}.${String(x.attrs[f.key])}`) : String(x.attrs[f.key])}</p>)}
      {x.address && <p data-testid="detail-address">📍 {x.address}</p>}
      {validCoord(x.lat, x.lng) && <>
        <iframe data-testid="detail-map" title={x.address || x.title} src={mapEmbedUrl({ lat: x.lat as number, lng: x.lng as number })} loading="lazy" referrerPolicy="no-referrer" style={{ width: '100%', height: 200, border: 0, borderRadius: 8 }} />
        <p><a data-testid="detail-directions" href={directionsUrl({ lat: x.lat as number, lng: x.lng as number })} target="_blank" rel="noopener noreferrer">🧭 {t('geo.directions')}</a></p>
      </>}
      <p style={{ whiteSpace: 'pre-wrap' }} data-testid="detail-desc">{desc}</p>
      <p><button className="link" data-testid="detail-translate" disabled={trBusy} onClick={() => void translate()}>{showTr ? t('listing.original') : t('listing.translate')}</button></p>
      {kind?.apply && <ExpiryLine listing={x} mine={mine} testid="detail-expiry" onDone={setMsg} />}
      {kind?.apply && <ApplyBox listing={x} basePath={basePath} />}
      <p className="muted">{owner.data?.nickname}</p>
      <div className="row">
        {mine ? <span className="muted">{t('detail.mine')}</span> : <button data-testid="detail-chat" onClick={() => act(() => openChat(repo, nav, x.ownerId, kind?.chatKind ?? 'trade', listingRef(x.id)))}>💬 {t('detail.chat')}</button>}
        <button data-testid="detail-fav" onClick={() => act(() => fav.toggle(x.id))}>{fav.has(x.id) ? '♥' : '♡'}</button>
        {!mine && <button onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) act(async () => { await repo.report('listing', x.id, r); setMsg(t('common.reported')) }) }}>{t('common.report')}</button>}
      </div>
      {msg && <p className="muted" data-testid="detail-msg">{msg}</p>}
    </section>
  )
}
