import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { openChat } from '../chat/openChat'
import { useAsync, useRepo, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import { errorKey } from '../ui/errorText'

/** 등록물 상세: 대화하기·관심·신고. 일자리·생활이 같은 화면을 쓴다. */
export default function ListingDetail({ basePath }: { basePath: string }) {
  const { id = '' } = useParams(); const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const { me } = useSession()
  const [msg, setMsg] = useState('')
  const l = useAsync((r) => r.listing(id), [id]); const owner = useAsync(async (r) => (l.data ? r.member(l.data.ownerId) : null), [l.data?.ownerId])
  const fav = useAsync(async (r) => (me ? (await r.favoriteIds()).includes(`listing:${id}`) : false), [id, me?.id])
  if (l.loading) return <p className="muted">{t('common.loading')}</p>
  if (!l.data) return <p className="muted" data-testid="not-found">{t('common.notFound')}</p>
  const x = l.data; const mine = me?.id === x.ownerId
  const act = (fn: () => Promise<unknown>) => fn().catch((e) => setMsg(t(errorKey(e))))
  return (
    <section data-testid="listing-detail">
      <Link to={`/${basePath}`}>← {t('common.back')}</Link>
      {x.imageUrl && <img className="hero" src={x.imageUrl} alt="" />}
      <h2>{x.title}</h2>
      <p className="muted">{t(`kind.${x.kind}` as const)} · {x.city} · {x.price}</p>
      <p style={{ whiteSpace: 'pre-wrap' }}>{x.desc}</p>
      <p className="muted">{owner.data?.nickname}</p>
      <div className="row">
        {mine ? <span className="muted">{t('detail.mine')}</span> : <button data-testid="detail-chat" onClick={() => act(() => openChat(repo, nav, x.ownerId, x.kind === 'job' ? 'job' : 'trade', `listing:${x.id}`))}>💬 {t('detail.chat')}</button>}
        <button data-testid="detail-fav" onClick={() => act(() => repo.toggleFavorite(`listing:${x.id}`))}>{fav.data ? '♥' : '♡'}</button>
        {!mine && <button onClick={() => { const r = window.prompt(t('common.reportReason')); if (r) act(async () => { await repo.report('listing', x.id, r); setMsg(t('common.reported')) }) }}>{t('common.report')}</button>}
      </div>
      {msg && <p className="muted" data-testid="detail-msg">{msg}</p>}
    </section>
  )
}
