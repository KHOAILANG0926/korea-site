import { useState } from 'react'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import { Link, useNavigate } from 'react-router-dom'
import { useAsync, useRepo, useSession } from '../../platform/data/provider'
import { COUNTRIES, LANGS, languageName, regionName, useI18n } from '../../platform/i18n'
import Gate from '../../platform/ui/Gate'
import { useSave } from '../../platform/ui/useSave'
import Avatar from '../../platform/ui/Avatar'
import PhoneField from '../../platform/auth/PhoneField'
import { dialFor, joinPhone, splitPhone } from '../../platform/auth/rules'
import { useListingPath } from '../../platform/blocks'
import { listingRef } from '../../platform/listings/ref'
import '../../platform/listings/jobMessages'
import { openChat } from '../../platform/chat/openChat'

export function Me() {
  const { t, language } = useI18n(); const repo = useRepo(); const { me, isStaff } = useSession(); const pathOf = useListingPath(); const nav = useNavigate()
  const friends = useAsync((r) => r.friends(), [], { needsLogin: true }); const blocked = useAsync((r) => r.blocked(), [], { needsLogin: true }); const mine = useAsync(async (r) => (me ? r.listings({ ownerId: me.id }) : []), [me?.id])
  const [p, setP] = useState<{ bio: string; headline: string; visa: string; biz: string } | null>(null); const saving = useSave(); const phoneSaving = useSave()
  const edit = (x: NonNullable<typeof p>) => { setP(x); saving.clear() }
  const v = p ?? { bio: me?.bio ?? '', headline: me?.seeker?.headline ?? '', visa: me?.seeker?.visa ?? '', biz: me?.business?.name ?? '' }
  return (
    <Gate>
      {me && <section>
        <h2>{t('me.title')}</h2>
        <div className="card"><h3>{t('me.account')}</h3>
          <div className="pf-photo"><Avatar member={me} size={64} /><div><span className="muted">{t('me.photo')}</span><div className="row">
            <label className="btn btn--ghost pf-file">{t('auth.photoPick')}<input data-testid="me-avatar" type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void repo.setAvatar(f).catch(() => alert(t('auth.photoBad'))) }} /></label>
            {me.avatarUrl && <button type="button" className="btn btn--ghost" onClick={() => void repo.setAvatar(null)}>{t('auth.photoRemove')}</button>}</div></div></div>
          <label>{t('auth.nickname')}<input data-testid="me-nick" defaultValue={me.nickname} onBlur={(e) => { if (e.target.value.trim() && e.target.value !== me.nickname) void repo.updateProfile({ nickname: e.target.value.trim() }) }} /></label>
          <label>{t('settings.country')}<select value={me.country} onChange={(e) => void repo.updateProfile({ country: e.target.value })}>{COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}</select></label>
          <label>{t('settings.language')}<select value={me.language} onChange={(e) => void repo.updateProfile({ language: e.target.value })}>{LANGS.map((l) => <option key={l} value={l}>{languageName(language, l)}</option>)}</select></label>
          <label>{t('me.nationality')}<select value={me.nationality ?? ''} onChange={(e) => void repo.updateProfile({ nationality: e.target.value })}><option value="">{t('auth.nationalityNone')}</option>{COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}</select></label>
          <MePhone key={me.phone ?? ''} stored={me.phone} country={me.country} saving={phoneSaving} />
          <label>{t('me.bio')}<textarea value={v.bio} onChange={(e) => edit({ ...v, bio: e.target.value })} /></label>
        </div>
        <div className="card"><h3>{t('me.seeker')}</h3>
          <label>{t('me.headline')}<input value={v.headline} onChange={(e) => edit({ ...v, headline: e.target.value })} /></label>
          <label>{t('me.visa')}<input value={v.visa} onChange={(e) => edit({ ...v, visa: e.target.value })} /></label>
        </div>
        <div className="card"><h3>{t('me.business')}</h3><label>{t('me.bizName')}<input value={v.biz} onChange={(e) => edit({ ...v, biz: e.target.value })} /></label></div>
        <button data-testid="me-save" disabled={saving.busy} onClick={() => void saving.save(() => repo.updateProfile({ bio: v.bio, seeker: v.headline || v.visa ? { headline: v.headline, visa: v.visa } : null, business: v.biz ? { name: v.biz } : null }), () => setP(null))}>{t('common.save')}</button>{saving.note('me-saved')}
        <div className="card"><h3>{t('me.plaza')}</h3><Link to="/plaza">{t('plaza.character')}</Link></div>
        <div className="card"><h3>{t('me.friends')}</h3>
          {(friends.data ?? []).length === 0 && <p className="muted">{t('common.none')}</p>}
          <ul className="list">{(friends.data ?? []).map(({ member, status }) => <li key={member.id} data-testid="friend"><span>{member.nickname} <small>{status === 'accepted' ? '✓' : status === 'pending-in' ? t('me.friendIn') : t('me.friendOut')}</small></span>
            <span>{status === 'pending-in' && <button data-testid="friend-accept" onClick={() => void repo.acceptFriend(member.id)}>{t('me.accept')}</button>}{status === 'accepted' && <button onClick={() => void openChat(repo, nav, member.id)}>{t('plaza.dm')}</button>}<button onClick={() => void repo.removeFriend(member.id)}>{t('me.remove')}</button></span></li>)}</ul>
        </div>
        <div className="card"><h3>{t('me.blocked')}</h3><ul className="list">{(blocked.data ?? []).map((m) => <li key={m.id}><span>{m.nickname}</span><button onClick={() => void repo.unblock(m.id)}>{t('common.unblock')}</button></li>)}</ul></div>
        <div className="card"><h3>{t('nav.jobs')}</h3><p><Link to="/jobs/applied" data-testid="me-applied">{t('apply.mine')}</Link> · <Link to="/jobs/hiring" data-testid="me-hiring">{t('apply.hiring')}</Link></p></div>
        <div className="card"><h3>{t('me.activity')} · {t('common.mine')}</h3>
          <ul className="list">{(mine.data ?? []).map((l) => <li key={l.id} data-testid="my-listing"><Link to={pathOf(l)}>{l.title}</Link><button onClick={() => void repo.hideListing(l.id)}>{t('common.hide')}</button></li>)}</ul></div>
        <button type="button" className="btn btn--ghost" data-testid="me-signout" onClick={() => void repo.signOut().then(() => nav('/', { replace: true }))}>{t('auth.signout')}</button>
        <p><Link to="/favorites">♡ {t('nav.favorites')}</Link> · <Link to="/notices">🔔 {t('nav.notices')}</Link> · <Link to="/account" data-testid="go-account">{t('acct.link')}</Link>{isStaff && <> · <Link to="/admin" data-testid="admin-link">{t('admin.title')}</Link></>}</p>
      </section>}
    </Gate>
  )
}

/** 내 정보의 휴대전화: 국가번호+번호를 입력하고 저장 버튼으로 저장(형식이 틀리면 안내). */
function MePhone({ stored, country, saving }: { stored?: string; country: string; saving: ReturnType<typeof useSave> }) {
  const { t } = useI18n(); const repo = useRepo(); const init = splitPhone(stored, dialFor(country)); const [v, setV] = useState(init); const [bad, setBad] = useState(false)
  return <div><PhoneField dial={v.dial} local={v.local} onChange={(x) => { setV(x); setBad(false); saving.clear() }} testId="me-phone" />{bad && <p className="auth-msg">{t('auth.phoneBad')}</p>}
    <button type="button" className="btn btn--ghost" data-testid="me-phone-save" disabled={saving.busy} onClick={() => { const p = joinPhone(v.dial, v.local); if (p === null) setBad(true); else void saving.save(() => repo.updateProfile({ phone: p })) }}>{t('common.save')}</button>{saving.note('me-phone-saved')}</div>
}

export function Favorites() {
  const { t } = useI18n(); const repo = useRepo(); const pathOf = useListingPath(); const items = useAsync((r) => r.favoriteListings(), [], { needsLogin: true }); const tx = useJobTitles(items.data ?? [])
  return <Gate><section><h2>{t('favorites.title')}</h2>{(items.data ?? []).length === 0 && !items.loading && <p className="muted">{t('common.none')}</p>}
    <ul className="list">{(items.data ?? []).map((l) => <li key={l.id} data-testid="favorite"><Link to={pathOf(l)}>{tx(l.title)}</Link><button onClick={() => void repo.toggleFavorite(listingRef(l.id))}>♥</button></li>)}</ul></section></Gate>
}

export function Notices() {
  const { t } = useI18n(); const repo = useRepo(); const nav = useNavigate(); const list = useAsync((r) => r.notices(), [], { needsLogin: true })
  return <Gate><section><h2>{t('notices.title')}</h2><button onClick={() => void repo.markNoticesRead()}>{t('notices.markRead')}</button>
    {(list.data ?? []).length === 0 && !list.loading && <p className="muted">{t('common.none')}</p>}
    <ul className="list">{(list.data ?? []).map((n) => <li key={n.id} data-testid="notice" style={{ fontWeight: n.read ? 400 : 700 }}><a href={n.link ?? '#'} onClick={(e) => { e.preventDefault(); if (n.link) nav(n.link) }}>{n.text}</a></li>)}</ul></section></Gate>
}
