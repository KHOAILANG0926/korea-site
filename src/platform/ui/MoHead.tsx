import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useSession } from '../data/provider'
import { useI18n } from '../i18n'
import LangCountry from './LangCountry'
import { Icon } from './icons'
import { isHere, linkOf } from './pcLinks'
import { pcText, type PcKey } from './pcText'

const TABS: PcKey[] = ['jobs', 'room', 'used', 'remit', 'hospital', 'shop', 'tips', 'qna', 'phone', 'move', 'clean', 'visa', 'korean', 'flight', 'shopping']

/** 휴대폰의 모든 화면이 같이 쓰는 머리(대표 2026-12-28 "아정당하고 똑같이"): 로고 줄 + 옆으로 미는 메뉴 줄. 보고 있는 메뉴에 밑줄. 대화 화면만 자체 머리를 쓴다. */
export default function MoHead({ unread }: { unread: number }) {
  const { t, language } = useI18n(); const x = pcText(language); const { me } = useSession(); const loc = useLocation(); const row = useRef<HTMLElement>(null)
  // 보고 있는 메뉴가 줄 밖에 있으면 보이는 곳으로 민다(화면은 그대로, 메뉴 줄만)
  useEffect(() => { const n = row.current; const on = n?.querySelector<HTMLElement>('.on'); if (n && on) n.scrollLeft = on.offsetLeft - (n.clientWidth - on.offsetWidth) / 2 }, [loc.pathname, loc.search, language])
  return (
    <header className="mo-top">
      <div><Link to="/" className="mo-logo">{t('app.name')}</Link><LangCountry />
        <Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 22 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
        {!me && <Link to="/auth" className="mo-login" data-testid="home-login">{t('auth.login')}</Link>}</div>
      <nav ref={row}><Link to="/" className={loc.pathname === '/' ? 'on' : ''}>{t('nav.home')}</Link>{TABS.map((k) => <Link key={k} to={linkOf(k)} className={isHere(k, loc) ? 'on' : ''}>{x(k)}</Link>)}</nav>
    </header>
  )
}
