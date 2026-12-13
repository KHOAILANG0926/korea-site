import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { openChat } from '../chat/openChat'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useKindDef } from '../blocks'
import { useFavorites } from './useFavorites'
import { listingRef } from './ref'
import { directionsUrl, mapEmbedUrl, validCoord } from '../geo/geo'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'
import { isExpired } from '../data/types'
import { ApplyBox } from './Applications'
import './jobMessages'

/** 등록물 상세: 대화하기·관심·신고. 일자리·생활이 같은 화면을 쓴다. */
export default function ListingDetail({ basePath }: { basePath: string }) {
  const { id = '' } = useParams(); const { t, language } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession(); const kindOf = useKindDef(); const fav = useFavorites()
  const [msg, setMsg] = useState('')
  const l = useAsync((r) => r.listing(id), [id]); const owner = useAsync(async (r) => (l.data ? r.member(l.data.ownerId) : null), [l.data?.ownerId])
  if (l.loading) return <p className="muted">{t('common.loading')}</p>
  if (!l.data) return <p className="muted" data-testid="not-found">{t('common.notFound')}</p>
  const x = l.data; const kind = kindOf(x.kind); const mine = me?.id === x.ownerId
  const act = (fn: () => Promise<unknown>) => fn().catch((e) => setMsg(t(errorKey(e))))
  return (
    <section data-testid="listing-detail">
      <Link to={`/${basePath}`}>← {t('common.back')}</Link>
      {x.imageUrl && <img className="hero" src={x.imageUrl} alt="" />}
      <h2>{x.title}</h2>
      <p className="muted">{t(kind?.labelKey ?? x.kind)} · {x.city} · {x.price}</p>
      {kind?.fields?.map((f) => (x.attrs[f.key] ?? '') !== '' && <p key={f.key} data-testid="detail-attr"><b>{t(f.labelKey)}</b> {String(x.attrs[f.key])}</p>)}
      {x.address && <p data-testid="detail-address">📍 {x.address}</p>}
      {validCoord(x.lat, x.lng) && <>
        <iframe data-testid="detail-map" title={x.address || x.title} src={mapEmbedUrl({ lat: x.lat as number, lng: x.lng as number })} loading="lazy" referrerPolicy="no-referrer" style={{ width: '100%', height: 200, border: 0, borderRadius: 8 }} />
        <p><a data-testid="detail-directions" href={directionsUrl({ lat: x.lat as number, lng: x.lng as number })} target="_blank" rel="noopener noreferrer">🧭 {t('geo.directions')}</a></p>
      </>}
      <p style={{ whiteSpace: 'pre-wrap' }}>{x.desc}</p>
      {x.expiresAt && <p className="muted" data-testid="detail-expiry">{isExpired(x) ? t('expiry.expired') : t('expiry.until', { d: new Date(x.expiresAt).toLocaleDateString(language) })}{mine && <> <button className="btn btn--ghost" data-testid="detail-renew" onClick={() => act(async () => { await repo.renewListing(x.id, 30); setMsg(t('expiry.renewed')) })}>{t('expiry.renew')}</button></>}</p>}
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
