import { NavLink, Outlet, Link, useLocation, useNavigate } from 'react-router-dom'
import { Suspense, useEffect } from 'react'
import { useI18n, type MsgKey } from '../i18n'
import { useAsync, useRepo, useSession } from '../data/provider'
import Toasts from './Toasts'
import IncomingCall from '../calls/IncomingCall'
import ErrorBoundary from './ErrorBoundary'
import LangCountry from './LangCountry'
import { Icon } from './icons'
import { PcFoot, PcHead } from './PcChrome'
import { useIsPc } from './useIsPc'

// 하단 고정 메뉴는 공통 시스템 5개(서비스가 아니라 모든 서비스를 관통하는 입구). 생활·일자리 등은 여기 두지 않는다.
const NAV: { to: string; key: MsgKey; icon: () => JSX.Element; id: string; end?: boolean }[] = [
  { to: '/', key: 'nav.home', icon: () => Icon.home(), id: 'home', end: true },
  { to: '/favorites', key: 'nav.favorites', icon: () => Icon.heart(), id: 'favorites' },
  { to: '/post', key: 'nav.post', icon: () => Icon.plus(), id: 'post' },
  { to: '/chat', key: 'nav.chat', icon: () => Icon.chat(), id: 'chat' },
  { to: '/me', key: 'nav.me', icon: () => Icon.user(), id: 'me' },
]

export default function Layout() {
  const { t } = useI18n(); const repo = useRepo(); const { me } = useSession(); const home = useLocation().pathname === '/'
  // 서버 모드: 약관 동의 전(Google 첫 로그인·기존 회원)이면 프로필 완성 화면으로 한 번 보낸다.
  const nav = useNavigate(); const path = useLocation().pathname
  // 대화 화면은 확정 시안 v2의 자체 머리(대화 허브·대화방)를 쓴다 → 사이트 머리를 숨기고, 휴대폰 대화방에서는 아래 메뉴도 숨긴다(입력줄 자리).
  const chat = path === '/chat' || path.startsWith('/chat/'); const room = path.startsWith('/chat/')
  const pc = useIsPc() && !chat // PC는 모든 화면이 같은 머리 줄·바닥글(대표 2026-12-25). 대화 화면만 자체 머리
  useEffect(() => { if (pc) void import('../theme/pcFonts') }, [pc])
  useEffect(() => { if (repo.mode === 'supabase' && me && !me.termsAcceptedAt && !['/welcome', '/auth/reset', '/terms', '/privacy'].includes(path)) nav('/welcome', { replace: true }) }, [repo.mode, me, path, nav])
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  return (
    <div className={`shell${chat ? ' shell--chat' : ''}${room ? ' shell--room' : ''}${pc ? ' shell--pc' : ''}`}>
      {pc && <PcHead unread={unread} />}
      {!pc && !home && !chat && (
        <header className="top">
          <Link to="/" className="brand">{t('app.name')}</Link>
          <div className="lang">
            <LangCountry />
            <Link to="/notices" aria-label={t('nav.notices')} className="bell">{Icon.bell({ size: 20 })}{unread > 0 && <b data-testid="unread-badge">{unread}</b>}</Link>
          </div>
        </header>
      )}
      {me?.suspendedUntil && me.suspendedUntil > Date.now() && <div className="banner" role="alert" data-testid="suspended-banner">{t('me.suspended')}</div>}
      {repo.mode === 'local' && <div className="banner" data-testid="local-banner">{t('app.localMode')}</div>}
      <main className={home ? 'main main--home' : chat ? 'main main--chat' : 'main'}>
        <ErrorBoundary resetKey={useLocation().pathname}><Suspense fallback={<p className="muted">{t('common.loading')}</p>}><Outlet /></Suspense></ErrorBoundary>
      </main>
      {pc && <PcFoot />}
      <Toasts />
      {me && <IncomingCall meId={me.id} />}
      {!pc && <nav className="tabs" aria-label="menu">
        {NAV.map((n) => <NavLink key={n.id} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'on' : '')} data-testid={`tab-${n.id}`}>{n.icon()}<span>{t(n.key)}</span></NavLink>)}
      </nav>}
    </div>
  )
}
