import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { StoreError, store, useStore, type ListingKind } from '../core'
import { useI18n, type MsgKey } from '../i18n'
import Gate from '../ui/Gate'

/** 일자리·생활이 같이 쓰는 목록(등록물 한 종류 구조). 서비스는 kinds만 다르다. */
export function ListingBoard({ kinds, titleKey, noteKey }: { kinds: ListingKind[]; titleKey: MsgKey; noteKey: MsgKey }) {
  const { t } = useI18n(); const nav = useNavigate()
  const [kind, setKind] = useState<ListingKind | ''>(''); const [q, setQ] = useState(''); const [msg, setMsg] = useState('')
  const me = useStore(() => store.me())
  const items = useStore(() => store.listings(undefined, q).filter((l) => kinds.includes(l.kind) && (!kind || l.kind === kind)))
  const talk = (ownerId: string, k: ListingKind, id: string) => {
    try { const th = store.openDirect(ownerId, k === 'job' ? 'job' : 'trade', `listing:${id}`); nav(`/chat/${th.id}`) } catch (e) { setMsg(e instanceof StoreError && e.code === 'not_signed_in' ? t('common.signInFirst') : t('common.blocked')) }
  }
  return (
    <section>
      <h2>{t(titleKey)}</h2><p className="muted">{t(noteKey)}</p>
      <div className="row">
        <input placeholder={t('home.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={kind} onChange={(e) => setKind(e.target.value as ListingKind | '')}>
          <option value="">{t('common.all')}</option>{kinds.map((k) => <option key={k} value={k}>{t(`kind.${k}` as const)}</option>)}
        </select>
      </div>
      {msg && <p className="muted">{msg}</p>}
      {items.length === 0 && <p className="muted" data-testid="listing-empty">{t('common.none')}</p>}
      <ul className="cards">{items.map((l) => (
        <li key={l.id} className="card" data-testid="listing">
          <b>{l.title}</b> <small>{t(`kind.${l.kind}` as const)} · {l.city} · {l.price}</small>
          <p>{l.desc}</p>
          <div className="row">
            <button onClick={() => { try { store.toggleFavorite(`listing:${l.id}`) } catch { setMsg(t('common.signInFirst')) } }}>{store.isFavorite(`listing:${l.id}`) ? '♥' : '♡'}</button>
            {me?.id !== l.ownerId && <button onClick={() => talk(l.ownerId, l.kind, l.id)}>{t('jobs.contact')}</button>}
            {me && me.id !== l.ownerId && <button onClick={() => { store.report('listing', l.id, 'reported'); setMsg(t('common.reported')) }}>{t('common.report')}</button>}
          </div>
        </li>
      ))}</ul>
    </section>
  )
}

export function PostForm() {
  const { t } = useI18n(); const nav = useNavigate()
  const [f, setF] = useState({ kind: 'job' as ListingKind, title: '', desc: '', price: '', city: '' })
  return (
    <Gate>
      <section>
        <h2>{t('post.title')}</h2>
        <form className="card" onSubmit={(e) => { e.preventDefault(); if (f.title.trim()) { store.createListing(f); nav(f.kind === 'job' ? '/jobs' : '/living') } }}>
          <label>{t('post.kind')}<select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ListingKind })} data-testid="post-kind">
            {(['job', 'room', 'used', 'shop'] as const).map((k) => <option key={k} value={k}>{t(`kind.${k}` as const)}</option>)}</select></label>
          <label>{t('common.title')}<input data-testid="post-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label>{t('common.desc')}<textarea value={f.desc} onChange={(e) => setF({ ...f, desc: e.target.value })} /></label>
          <label>{t('common.price')}<input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
          <label>{t('common.city')}<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
          <button data-testid="post-submit">{t('common.register')}</button>
        </form>
      </section>
    </Gate>
  )
}
