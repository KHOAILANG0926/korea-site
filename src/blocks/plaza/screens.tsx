import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { openChat } from '../../platform/chat/openChat'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import type { Gender } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'
import PlazaStage from './PlazaStage'
import Gate from '../../platform/ui/Gate'
import { errorKey } from '../../platform/ui/errorText'
import { useSave } from '../../platform/ui/useSave'

function CharacterForm() {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession(); const saving = useSave()
  const mine = useAsync((r) => r.myCharacter(), [], { needsLogin: true }).data
  const [f, setF] = useState<{ name: string; age: number; gender: Gender; city: string } | null>(null)
  const v = f ?? { name: mine?.name ?? '', age: mine?.age ?? 20, gender: (mine?.gender ?? 'other') as Gender, city: mine?.city ?? '' }
  return (
    <form className="card" onChange={saving.clear} onSubmit={(e) => { e.preventDefault(); void saving.save(() => repo.saveCharacter(v)) }}>
      <h3>{mine ? t('plaza.character') : t('plaza.makeChar')}</h3>
      <button type="button" className="link" onClick={() => me && setF({ ...v, name: me.nickname })}>{t('plaza.useSignup')}</button>
      <label>{t('plaza.charName')}<input data-testid="char-name" value={v.name} onChange={(e) => setF({ ...v, name: e.target.value })} /></label>
      <label>{t('plaza.charAge')}<input type="number" min={1} max={120} value={v.age} onChange={(e) => setF({ ...v, age: Number(e.target.value) })} /></label>
      <label>{t('plaza.charGender')}<select value={v.gender} onChange={(e) => setF({ ...v, gender: e.target.value as Gender })}>
        {(['male', 'female', 'other'] as const).map((g) => <option key={g} value={g}>{t(`gender.${g}` as const)}</option>)}</select></label>
      <label>{t('plaza.charCity')}<input value={v.city} onChange={(e) => setF({ ...v, city: e.target.value })} /></label>
      <button data-testid="char-save" disabled={saving.busy}>{t('common.save')}</button>{saving.note('char-saved')}
    </form>
  )
}

export function PlazaHome() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate()
  const mine = useAsync((r) => r.myCharacter(), [], { needsLogin: true }); const online = useAsync((r) => r.onlinePeople(), [], { needsLogin: true }); const rooms = useAsync((r) => r.rooms(), [], { needsLogin: true })
  const [roomName, setRoomName] = useState(''); const [err, setErr] = useState(''); const [pick, setPick] = useState<string | null>(null)
  const go = (p: Promise<unknown>) => p.catch((e) => setErr(t(errorKey(e))))
  return (
    <Gate>
      <section>
        <h2>{t('plaza.title')}</h2>
        <div className="row"><Link to="/plaza/people" className="btn" data-testid="people-link">{t('plaza.people')}</Link></div>
        {mine.loading ? <p className="muted">{t('common.loading')}</p> : !mine.data ? <><p className="muted">{t('plaza.needChar')}</p><CharacterForm /></> : (
          <>
            <PlazaStage name={mine.data.name}>
              {(online.data ?? []).map((p, i) => <button key={p.character.memberId} className="avatar pa-drift" style={{ left: `${12 + ((i * 23) % 70)}%`, top: `${20 + ((i * 31) % 55)}%`, zIndex: 3000, animationDelay: `${-(i * 2.3) % 9}s`, animationDuration: `${8 + (i % 4)}s` }} title={p.character.name} onClick={(e) => { e.stopPropagation(); setPick(p.character.memberId) }} data-testid="avatar">{p.character.name.slice(0, 1)}</button>)}
            </PlazaStage>
            {(() => { const c = (online.data ?? []).find((p) => p.character.memberId === pick)?.character; return c && (
              <div className="card" data-testid="profile-card">
                <h3>{c.name}</h3><p className="muted">{c.age} · {t(`gender.${c.gender}` as const)} · {c.city}</p>
                <div className="row"><button data-testid="profile-dm" onClick={() => void go(openChat(repo, nav, c.memberId))}>{t('plaza.dm')}</button><button className="link" onClick={() => setPick(null)}>{t('common.cancel')}</button></div>
              </div>) })()}
            <h3>{t('plaza.online')} ({(online.data ?? []).length})</h3>
            {(online.data ?? []).length === 0 && <p className="muted">{t('plaza.empty')}</p>}
            <ul className="list">{(online.data ?? []).map((p) => <li key={p.character.memberId}><span>{p.character.name} · {p.character.city}</span><button onClick={() => go(openChat(repo, nav, p.character.memberId))}>{t('plaza.dm')}</button></li>)}</ul>
            <h3>{t('plaza.rooms')}</h3>
            <ul className="list">{(rooms.data ?? []).map((r) => <li key={r.id} data-testid="room"><span>{r.title} ({r.memberCount})</span><button onClick={() => go(repo.joinRoom(r.id).then(() => nav(`/chat/${r.id}`)))}>{t('plaza.join')}</button></li>)}</ul>
            <form className="row" onSubmit={(e) => { e.preventDefault(); if (roomName.trim()) void go(repo.createRoom(roomName).then((id) => nav(`/chat/${id}`))) }}>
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
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate()
  const [sp] = useSearchParams()
  const [q, setQ] = useState({ name: sp.get('name') ?? '', gender: '' as Gender | '', city: '' }); const [err, setErr] = useState('')
  const res = useAsync((r) => r.findPeople(q), [q.name, q.gender, q.city], { needsLogin: true })
  const status = useAsync(async (r) => { const m: Record<string, string> = {}; for (const p of res.data ?? []) m[p.character.memberId] = await r.friendStatus(p.character.memberId); return m }, [res.data])
  const go = (p: Promise<unknown>) => p.catch((e) => setErr(t(errorKey(e))))
  return (
    <Gate>
      <section>
        <h2>{t('plaza.people')}</h2><p className="muted">{t('plaza.findHint')}</p>
        <div className="row">
          <input data-testid="find-name" placeholder={t('plaza.search.name')} value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} />
          <select value={q.gender} onChange={(e) => setQ({ ...q, gender: e.target.value as Gender | '' })}><option value="">{t('common.all')}</option>{(['male', 'female', 'other'] as const).map((g) => <option key={g} value={g}>{t(`gender.${g}` as const)}</option>)}</select>
          <input placeholder={t('plaza.search.city')} value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} />
        </div>
        {(res.data ?? []).length === 0 && !res.loading && <p className="muted">{t('search.empty')}</p>}
        <ul className="list">{(res.data ?? []).map((p) => { const c = p.character; const st = status.data?.[c.memberId]; return (
          <li key={c.memberId} data-testid="person"><span>{c.name} · {t(`gender.${c.gender}` as const)} · {c.city}{p.online ? ' 🟢' : ''}</span>
            <span>
              {st === 'none' && <button data-testid="friend-add" onClick={() => go(repo.requestFriend(c.memberId))}>{t('chat.friendReq')}</button>}
              {st === 'accepted' && <small>✓ {t('chat.friend')}</small>}
              <button data-testid="person-chat" onClick={() => go(openChat(repo, nav, c.memberId))}>{t('plaza.dm')}</button>
            </span></li>) })}</ul>
        {err && <p className="muted">{err}</p>}
      </section>
    </Gate>
  )
}
