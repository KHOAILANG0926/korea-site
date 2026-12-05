import { useState } from 'react'
import { Link } from 'react-router-dom'
import { store, useStore } from '../core'
import { COUNTRIES, LANGS, languageName, regionName, useI18n } from '../i18n'
import Gate from '../ui/Gate'

export default function Me() {
  const { t, language } = useI18n(); const me = useStore(() => store.me())
  const friends = useStore(() => store.friendsOf()); const blocked = useStore(() => store.blockedByMe()); const mine = useStore(() => store.myListings())
  const [p, setP] = useState({ bio: me?.bio ?? '', headline: me?.seeker?.headline ?? '', visa: me?.seeker?.visa ?? '', biz: me?.business?.name ?? '' })
  return (
    <Gate>
      {me && <section>
        <h2>{t('me.title')}</h2>
        <div className="card"><h3>{t('me.account')}</h3>
          <label>{t('auth.nickname')}<input value={me.nickname} onChange={(e) => store.updateProfile({ nickname: e.target.value })} /></label>
          <label>{t('settings.country')}<select value={me.country} onChange={(e) => store.updateProfile({ country: e.target.value })}>{COUNTRIES.map((c) => <option key={c} value={c}>{regionName(language, c)}</option>)}</select></label>
          <label>{t('settings.language')}<select value={me.language} onChange={(e) => store.updateProfile({ language: e.target.value })}>{LANGS.map((l) => <option key={l} value={l}>{languageName(language, l)}</option>)}</select></label>
          <label>{t('me.bio')}<textarea value={p.bio} onChange={(e) => setP({ ...p, bio: e.target.value })} /></label>
        </div>
        <div className="card"><h3>{t('me.seeker')}</h3>
          <label>{t('me.headline')}<input value={p.headline} onChange={(e) => setP({ ...p, headline: e.target.value })} /></label>
          <label>{t('me.visa')}<input value={p.visa} onChange={(e) => setP({ ...p, visa: e.target.value })} /></label>
        </div>
        <div className="card"><h3>{t('me.business')}</h3><label>{t('me.bizName')}<input value={p.biz} onChange={(e) => setP({ ...p, biz: e.target.value })} /></label></div>
        <button data-testid="me-save" onClick={() => store.updateProfile({ bio: p.bio, seeker: p.headline || p.visa ? { headline: p.headline, visa: p.visa } : null, business: p.biz ? { name: p.biz } : null })}>{t('common.save')}</button>
        <div className="card"><h3>{t('me.plaza')}</h3><Link to="/plaza">{t('plaza.character')}</Link></div>
        <div className="card"><h3>{t('me.friends')}</h3>
          {friends.length === 0 && <p className="muted">{t('common.none')}</p>}
          <ul className="list">{friends.map(({ member, status }) => <li key={member.id}><span>{member.nickname} <small>{status === 'accepted' ? '✓' : status === 'pending-in' ? t('me.friendIn') : t('me.friendOut')}</small></span>
            <span>{status === 'pending-in' && <button onClick={() => store.acceptFriend(member.id)}>{t('me.accept')}</button>}<button onClick={() => store.removeFriend(member.id)}>{t('me.remove')}</button></span></li>)}</ul>
        </div>
        <div className="card"><h3>{t('me.blocked')}</h3><ul className="list">{blocked.map((m) => <li key={m.id}><span>{m.nickname}</span><button onClick={() => store.unblock(m.id)}>{t('common.unblock')}</button></li>)}</ul></div>
        <div className="card"><h3>{t('me.activity')} · {t('common.mine')}</h3>
          <ul className="list">{mine.map((l) => <li key={l.id}><span>{l.title}</span><button onClick={() => store.hideListing(l.id)}>{t('common.hide')}</button></li>)}</ul></div>
        <p><Link to="/favorites">♡ {t('nav.favorites')}</Link> · <Link to="/auth">{t('auth.title')}</Link></p>
      </section>}
    </Gate>
  )
}
