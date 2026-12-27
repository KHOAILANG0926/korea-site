import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { openChat } from '../../platform/chat/openChat'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import type { PersonHit } from '../../platform/data/repo'
import type { Gender } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'
import Gate from '../../platform/ui/Gate'
import { errorKey } from '../../platform/ui/errorText'
import { useSave } from '../../platform/ui/useSave'

function CharacterForm({ onClose }: { onClose?: () => void }) {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession(); const saving = useSave()
  const mine = useAsync((r) => r.myCharacter(), [], { needsLogin: true }).data
  const [f, setF] = useState<{ name: string; age: number; gender: Gender; city: string } | null>(null)
  const v = f ?? { name: mine?.name ?? '', age: mine?.age ?? 20, gender: (mine?.gender ?? 'other') as Gender, city: mine?.city ?? '' }
  return (
    <form className="pz-box pz-form" onChange={saving.clear} onSubmit={(e) => { e.preventDefault(); void saving.save(() => repo.saveCharacter(v)) }}>
      <div className="pz-h"><h3>{mine ? t('plaza.character') : t('plaza.makeChar')}</h3><button type="button" className="link" onClick={() => me && setF({ ...v, name: me.nickname })}>{t('plaza.useSignup')}</button></div>
      <div className="pz-fields">
        <label>{t('plaza.charName')}<input data-testid="char-name" value={v.name} onChange={(e) => setF({ ...v, name: e.target.value })} /></label>
        <label>{t('plaza.charAge')}<input type="number" min={1} max={120} value={v.age} onChange={(e) => setF({ ...v, age: Number(e.target.value) })} /></label>
        <label>{t('plaza.charGender')}<select value={v.gender} onChange={(e) => setF({ ...v, gender: e.target.value as Gender })}>
          {(['male', 'female', 'other'] as const).map((g) => <option key={g} value={g}>{t(`gender.${g}` as const)}</option>)}</select></label>
        <label>{t('plaza.charCity')}<input value={v.city} onChange={(e) => setF({ ...v, city: e.target.value })} /></label>
      </div>
      <div className="pz-end">{saving.note('char-saved')}{onClose && <button type="button" className="pz-sub" onClick={onClose}>{t('common.close')}</button>}<button data-testid="char-save" disabled={saving.busy}>{t('common.save')}</button></div>
    </form>
  )
}

/** 광장 그림(1280x853) 위에 서는 자리. 첫 자리(가운데 잔디)는 나. */
const SPOTS = [[582, 620], [470, 560], [694, 560], [790, 640], [690, 710], [400, 650], [500, 720], [860, 560], [320, 580], [890, 690], [290, 690]] as const
/** 사람 그림 묶음(plaza-people.webp 661x91) 안의 [x, 폭]. 앞을 보고 선 사람만. */
const FIGURES = [[530, 40], [0, 43], [43, 39], [340, 38], [570, 42], [612, 49], [378, 39], [417, 38]] as const

/** 지금 광장에 있는 실제 접속자만 이름표를 달고 선다(배경 그림은 흐리게 두어 누가 진짜 접속자인지 헷갈리지 않게). 자리가 모자라면 아래 목록에서 본다. */
function Scene({ myName, people, onPick }: { myName: string; people: PersonHit[]; onPick: (id: string) => void }) {
  const { t } = useI18n()
  const stand = (i: number) => { const [x, y] = SPOTS[i]; return { left: `${x / 12.8}%`, top: `${y / 8.53}%`, zIndex: y } }
  const fig = (i: number) => { const [x, w] = FIGURES[i % FIGURES.length]; return <i style={{ ['--x' as string]: x, ['--w' as string]: w }} aria-hidden="true" /> }
  return (
    <div className="pz-scene" data-testid="stage" role="group" aria-label={t('plaza.stage')}>
      <div className="pz-world">
        <span className="pz-bg" aria-hidden="true" />
        <span className="pz-who pz-who--me" style={stand(0)}><b>{t('plaza.me')} · {myName}</b>{fig(0)}</span>
        {people.slice(0, SPOTS.length - 1).map((p, i) => <button key={p.character.memberId} className="pz-who" style={stand(i + 1)} onClick={() => onPick(p.character.memberId)} data-testid="avatar"><b>{p.character.name}</b>{fig(i + 1)}</button>)}
      </div>
      <p className="pz-now">{t('plaza.nowHere').replace('{n}', String(people.length + 1))}</p>
    </div>
  )
}

export function PlazaHome() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate()
  const mine = useAsync((r) => r.myCharacter(), [], { needsLogin: true }); const online = useAsync((r) => r.onlinePeople(), [], { needsLogin: true }); const rooms = useAsync((r) => r.rooms(), [], { needsLogin: true })
  const [roomName, setRoomName] = useState(''); const [err, setErr] = useState(''); const [edit, setEdit] = useState(false)
  const go = (p: Promise<unknown>) => p.catch((e) => setErr(t(errorKey(e))))
  const chat = (id: string) => void go(openChat(repo, nav, id)); const people = online.data ?? []; const open = rooms.data ?? []; const c = mine.data
  return (
    <Gate>
      <section className="pz">
        <div className="pz-top">
          <div><h2>{t('plaza.title')}</h2><p>{c ? t('plaza.lead') : t('plaza.needChar')}</p></div>
          {c && <Link to="/plaza/people" className="btn pz-sub" data-testid="people-link">{t('plaza.people')}</Link>}
        </div>
        {mine.loading ? <p className="muted">{t('common.loading')}</p> : !c ? <CharacterForm /> : (
          <>
            <Scene myName={c.name} people={people} onPick={chat} />
            <div className="pz-mine"><span><b>{c.name}</b>{[c.age, t(`gender.${c.gender}` as const), c.city].filter(Boolean).join(' · ')}</span><button className="link" aria-expanded={edit} onClick={() => setEdit(!edit)} data-testid="char-edit">{t('plaza.editChar')}</button></div>
            {edit && <CharacterForm onClose={() => setEdit(false)} />}
            {err && <p className="pz-err" role="alert">{err}</p>}
            <div className="pz-cols">
              <div className="pz-box">
                <div className="pz-h"><h3>{t('plaza.rooms')}</h3>{open.length > 0 && <em>{open.length}</em>}</div>
                {open.length === 0 && <p className="pz-none">{t('plaza.noRoom')}</p>}
                <ul>{open.map((r) => <li key={r.id} data-testid="room"><span><b>{r.title}</b><small>{t('plaza.inRoom').replace('{n}', String(r.memberCount))}</small></span><button className="pz-sub" onClick={() => go(repo.joinRoom(r.id).then(() => nav(`/chat/${r.id}`)))}>{t('plaza.join')}</button></li>)}</ul>
                <form className="pz-new" onSubmit={(e) => { e.preventDefault(); if (roomName.trim()) void go(repo.createRoom(roomName).then((id) => nav(`/chat/${id}`))) }}>
                  <input data-testid="room-name" aria-label={t('plaza.roomName')} placeholder={t('plaza.roomName')} value={roomName} onChange={(e) => setRoomName(e.target.value)} /><button data-testid="room-create">{t('plaza.newRoom')}</button>
                </form>
              </div>
              <div className="pz-box">
                <div className="pz-h"><h3>{t('plaza.online')}</h3>{people.length > 0 && <em>{people.length}</em>}</div>
                {people.length === 0 && <p className="pz-none">{t('plaza.empty')}</p>}
                <ul>{people.map((p) => <li key={p.character.memberId}><span><b>{p.character.name}</b><small>{p.character.city}</small></span><button className="pz-sub" onClick={() => chat(p.character.memberId)}>{t('plaza.dm')}</button></li>)}</ul>
              </div>
            </div>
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
