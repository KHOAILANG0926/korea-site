import { Link, useLocation } from 'react-router-dom'
import { popularsOf, useBlocks } from '../blocks'
import { useAsync, useSession } from '../data/provider'
import { useI18n } from '../i18n'
import LangCountry from './LangCountry'
import { Icon } from './icons'
import { linkOf } from './pcLinks'
import { pcText, type PcKey } from './pcText'

// PC의 모든 화면이 같이 쓰는 머리 줄·바닥글·오른쪽 바로가기(대표 2026-12-25 '첫화면 B'). 대화 화면은 자체 머리(확정 시안 v2)를 쓴다.
const INFO: PcKey[] = ['qna', 'tips', 'reviews', 'events', 'ads']
const NAV: PcKey[] = ['jobs', 'room', 'used', 'shopping', 'phone', 'remit', 'move', 'clean', 'hospital', 'visa', 'korean', 'flight', 'car', 'shop']
/** 창이 좁으면(1360px 미만) 메뉴 줄에서 빼고 ≡ 안에 보이는 것 — 메뉴 줄이 두 줄이 되지 않게 */
const LATE: PcKey[] = ['korean', 'flight', 'car', 'shop']
const MINE = [['/me', 'nav.me'], ['/chat', 'nav.chat'], ['/favorites', 'nav.favorites'], ['/notices', 'nav.notices'], ['/post', 'home.post']] as const

export function PcHead({ unread }: { unread: number }) {
  const { t, language } = useI18n(); const x = pcText(language); const { me } = useSession(); const { pathname, search } = useLocation()
  const kinds = popularsOf(useBlocks()).flatMap((p) => p.kinds); const n = useAsync((r) => r.listings({ kinds }), [kinds.join()]).data?.length ?? 0
  const here = (k: PcKey) => { const [path, q] = linkOf(k).split('?'); return q ? pathname === path && search.includes(q) : pathname === path || pathname.startsWith(`${path}/`) }
  return (
    <div className="pc">
      <Link to="/jobs" className="pc-strip">{n > 0 && x('strip', n).split(/(\d+개?)/).map((w, i) => (i % 2 ? <b key={i}>{w}</b> : w))}</Link>
      <header className="pc-top"><Link to="/" className="pc-logo">{t('app.name')}</Link>
        <nav className="pc-info">{INFO.map((k) => <Link key={k} to={linkOf(k)} className={here(k) ? 'on' : ''}>{x(k)}</Link>)}</nav>
        <div className="pc-top-r"><LangCountry className="pills" /><Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 22 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
          {me ? <Link to="/me" className="login-pill">{t('nav.me')}</Link> : <Link to="/auth" className="login-pill" data-testid="home-login">{x('login')}</Link>}</div></header>
      <nav className="pc-nav">{NAV.map((k) => <Link key={k} to={linkOf(k)} className={`${LATE.includes(k) ? 'late' : ''}${here(k) ? ' on' : ''}`}>{x(k)}</Link>)}
        <details key={pathname} className="pc-all"><summary aria-label={x('menu')}><i /><i /><i /></summary><div>{LATE.map((k) => <Link key={k} to={linkOf(k)} className="late">{x(k)}</Link>)}{MINE.map(([to, k]) => <Link key={to} to={to}>{t(k)}</Link>)}</div></details></nav>
    </div>
  )
}

export function PcFoot() {
  const { t, language } = useI18n(); const x = pcText(language)
  return (
    <div className="pc">
      <footer className="pc-foot"><div><div><b className="pc-logo">{t('app.name')}</b><p>{x('fNote')}</p></div>
        <nav><b>{x('fFind')}</b>{(['jobs', 'room', 'used', 'shop'] as PcKey[]).map((k) => <Link key={k} to={linkOf(k)}>{x(k)}</Link>)}</nav>
        <nav><b>{x('fLife')}</b>{(['phone', 'remit', 'hospital', 'moveClean'] as PcKey[]).map((k) => <Link key={k} to={linkOf(k === 'moveClean' ? 'move' : k)}>{x(k)}</Link>)}</nav>
        <nav><b>{x('fInfo')}</b><Link to={linkOf('qna')}>{x('qna')}</Link><Link to={linkOf('ads')}>{x('ads')}</Link><Link to="/terms">{t('auth.viewTerms')}</Link><Link to="/privacy">{t('auth.viewPrivacy')}</Link></nav></div></footer>
      <nav className="pc-quick"><Link to="/search" aria-label={t('home.search')}>{Icon.search({ size: 21 })}</Link><Link to="/chat" aria-label={t('nav.chat')}>{Icon.chat({ size: 21 })}</Link><Link to="/post" aria-label={t('home.post')}>{Icon.plus({ size: 21 })}</Link><Link to="/favorites" aria-label={t('nav.favorites')}>{Icon.heart({ size: 21 })}</Link></nav>
    </div>
  )
}
