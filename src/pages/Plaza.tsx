import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { StoreError, store, useStore, type Gender } from '../core'
import { useI18n } from '../i18n'
import Gate from '../ui/Gate'
import { DESIGN } from '../theme/designAssets'

function CharacterForm() {
  const { t } = useI18n(); const me = useStore(() => store.me()); const mine = useStore(() => (me ? store.characterOf(me.id) : null))
  const [f, setF] = useState({ name: mine?.name ?? '', age: mine?.age ?? 20, gender: (mine?.gender ?? 'other') as Gender, city: mine?.city ?? '' })
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); store.saveCharacter(f) }}>
      <h3>{t('plaza.makeChar')}</h3>
      <button type="button" className="link" onClick={() => me && setF({ ...f, name: me.nickname })}>{t('plaza.useSignup')}</button>
      <label>{t('plaza.charName')}<input data-testid="char-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>{t('plaza.charAge')}<input type="number" min={1} max={120} value={f.age} onChange={(e) => setF({ ...f, age: Number(e.target.value) })} /></label>
      <label>{t('plaza.charGender')}<select value={f.gender} onChange={(e) => setF({ ...f, gender: e.target.value as Gender })}>
        {(['male', 'female', 'other'] as const).map((g) => <option key={g} value={g}>{t(`gender.${g}` as const)}</option>)}</select></label>
      <label>{t('plaza.charCity')}<input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
      <button data-testid="char-save">{t('common.save')}</button>
    </form>
  )
}

export function PlazaHome() {
  const { t } = useI18n(); const nav = useNavigate()
  const me = useStore(() => store.me()); const mine = useStore(() => (me ? store.characterOf(me.id) : null))
  const online = useStore(() => store.onlineCharacters()); const rooms = useStore(() => store.openRooms())
  const [roomName, setRoomName] = useState(''); const [err, setErr] = useState('')
  useEffect(() => { store.heartbeat() }, [])
  const dm = (id: string) => { try { nav(`/chat/${store.openDirect(id).id}`) } catch (e) { setErr(e instanceof StoreError && e.code === 'blocked' ? t('common.blocked') : t('common.signInFirst')) } }
  return (
    <Gate>
      <section>
        <h2>{t('plaza.title')}</h2>
        <div className="row"><Link to="/plaza/people" className="btn">{t('plaza.people')}</Link></div>
        {!mine ? <><p className="muted">{t('plaza.needChar')}</p><CharacterForm /></> : (
          <>
            {/* 무대: 배경 이미지는 theme/designAssets에서 나중에 끼운다(지금은 색 바탕만). */}
            <div className="stage" aria-label={t('plaza.stage')} data-testid="stage" style={DESIGN.plazaBackdrop ? { backgroundImage: `url(${DESIGN.plazaBackdrop})` } : undefined}>
              <span className="avatar me" title={mine.name}>{mine.name.slice(0, 1)}</span>
              {online.map((c, i) => <button key={c.memberId} className="avatar" style={{ left: `${12 + ((i * 23) % 70)}%`, top: `${20 + ((i * 31) % 55)}%` }} title={c.name} onClick={() => dm(c.memberId)} data-testid="avatar">{c.name.slice(0, 1)}</button>)}
            </div>
            <h3>{t('plaza.online')} ({online.length})</h3>
            {online.length === 0 && <p className="muted">{t('plaza.empty')}</p>}
            <ul className="list">{online.map((c) => <li key={c.memberId}><span>{c.name} · {c.city}</span><button onClick={() => dm(c.memberId)}>{t('plaza.dm')}</button></li>)}</ul>
            <h3>{t('plaza.rooms')}</h3>
            <ul className="list">{rooms.map((r) => <li key={r.id}><span>{r.title} ({r.memberIds.length})</span><button onClick={() => { store.joinRoom(r.id); nav(`/chat/${r.id}`) }}>{t('plaza.join')}</button></li>)}</ul>
            <form className="row" onSubmit={(e) => { e.preventDefault(); if (roomName.trim()) { nav(`/chat/${store.createRoom(roomName).id}`) } }}>
              <input data-testid="room-name" placeholder={t('plaza.roomName')} value={roomName} onChange={(e) => setRoomName(e.target.value)} /><button data-testid="room-create">{t('plaza.newRoom')}</button>
            </form>
            {err && <p className="muted">{err}</p>}
            <CharacterForm />
          </>
        )}
      </section>
    </Gate>
  )
}

export function People() {
  const { t } = useI18n(); const nav = useNavigate()
  const [q, setQ] = useState({ name: '', gender: '' as Gender | '', city: '' }); const [err, setErr] = useState('')
  const res = useStore(() => store.findPeople(q))
  return (
    <Gate>
      <section>
        <h2>{t('plaza.people')}</h2>
        <div className="row">
          <input data-testid="find-name" placeholder={t('plaza.search.name')} value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} />
          <select value={q.gender} onChange={(e) => setQ({ ...q, gender: e.target.value as Gender | '' })}><option value="">{t('common.all')}</option>{(['male', 'female', 'other'] as const).map((g) => <option key={g} value={g}>{t(`gender.${g}` as const)}</option>)}</select>
          <input placeholder={t('plaza.search.city')} value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} />
        </div>
        {res.length === 0 && <p className="muted">{t('search.empty')}</p>}
        <ul className="list">{res.map((c) => <li key={c.memberId} data-testid="person"><span>{c.name} · {t(`gender.${c.gender}` as const)} · {c.city}{store.isOnline(c.memberId) ? ' 🟢' : ''}</span>
          <button onClick={() => { try { nav(`/chat/${store.openDirect(c.memberId).id}`) } catch { setErr(t('common.blocked')) } }}>{t('plaza.dm')}</button></li>)}</ul>
        {err && <p className="muted">{err}</p>}
      </section>
    </Gate>
  )
}
