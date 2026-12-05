import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { store, useStore } from '../core'
import { useI18n } from '../i18n'

export default function Auth() {
  const { t, language, country } = useI18n(); const nav = useNavigate()
  const [nick, setNick] = useState('')
  const members = useStore(() => store.snapshot().members); const me = useStore(() => store.me())
  return (
    <section>
      <h2>{t('auth.title')}</h2>
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (nick.trim()) { store.signUp({ nickname: nick, country, language }); nav('/') } }}>
        <label>{t('auth.nickname')}<input data-testid="nick" value={nick} onChange={(e) => setNick(e.target.value)} /></label>
        <button data-testid="signup">{t('auth.signup')}</button>
      </form>
      <h3>{t('auth.members')}</h3>
      {members.length === 0 && <p className="muted">{t('common.none')}</p>}
      <ul className="list">{members.map((m) => (
        <li key={m.id}><span>{m.nickname}{me?.id === m.id ? ' ✓' : ''}</span><button onClick={() => { store.switchTo(m.id); nav('/') }}>{t('auth.pick')}</button></li>
      ))}</ul>
      {me && <button onClick={() => store.signOut()}>{t('auth.signout')}</button>}
    </section>
  )
}
