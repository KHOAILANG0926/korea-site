import { Link } from 'react-router-dom'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import { Icon } from '../../platform/ui/icons'
import LangCountry from '../../platform/ui/LangCountry'
import { linkOf } from '../../platform/ui/pcLinks'
import { pcText, type PcKey } from '../../platform/ui/pcText'
import { PcIcon, PcIconDefs } from '../../platform/ui/PcIcons'
import PlazaLife from '../../platform/ui/PlazaLife'
import { Faq, HospitalAsk, Jobs, MenuLink, Services } from './HomePc'
import SearchBox from './SearchBox'

const TABS: PcKey[] = ['jobs', 'room', 'used', 'remit', 'hospital', 'shop', 'tips', 'qna']
const TILES: PcKey[] = ['part', 'full', 'room', 'used', 'shop', 'hospital', 'remit', 'phone', 'visa', 'move', 'clean', 'korean', 'flight', 'shopping', 'tips']

/** 휴대폰 메인 — 대표 2026-12-28 "아정당하고 똑같이": 메뉴 줄 → 큰 그림 카드 → 어두운 서비스 15칸 → 새 일자리 → 병원 → 생활 서비스 → 질문 → 광고. 내용(공고·링크·글)은 PC 메인과 같은 부품을 쓴다. */
export default function HomeMo() {
  const { t, language } = useI18n(); const x = pcText(language); const { me } = useSession()
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  return (
    <div className="mo"><PcIconDefs />
      <header className="mo-top">
        <div><Link to="/" className="mo-logo">{t('app.name')}</Link><LangCountry />
          <Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 22 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
          {!me && <Link to="/auth" className="mo-login" data-testid="home-login">{t('auth.login')}</Link>}</div>
        <nav><Link to="/" className="on">{t('nav.home')}</Link>{TABS.map((k) => <Link key={k} to={linkOf(k)}>{x(k)}</Link>)}</nav>
      </header>
      <section className="mo-hero">
        <Link to="/plaza" className="mo-pic" aria-label={t('nav.plaza')} data-testid="svc-plaza"><PlazaLife /></Link>
        <div><p>{x('sub')}</p><h1>{x('title')}</h1><SearchBox /></div>
      </section>
      <section className="mo-all"><h2>{x('moAll')}</h2><p>{x('moAllSub')}</p><nav>{TILES.map((id) => <MenuLink key={id} id={id} />)}</nav></section>
      <div className="mo-warm"><ErrorBoundary><Jobs /></ErrorBoundary></div>
      <HospitalAsk icon />
      <div className="mo-cool"><Services /></div>
      <Faq />
      <Link to={linkOf('ads')} className="mo-ad"><span>{x('ad')}</span><b>{x('ads')}</b><PcIcon id="shopping" /></Link>
      <footer className="mo-foot"><p>{x('fNote')}</p><Link to="/terms">{t('auth.viewTerms')}</Link><Link to="/privacy">{t('auth.viewPrivacy')}</Link></footer>
    </div>
  )
}
