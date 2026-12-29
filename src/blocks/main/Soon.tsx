import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../../platform/i18n'
import { PcIcon, PcIconDefs } from '../../platform/ui/PcIcons'
import { pcText, type PcKey } from '../../platform/ui/pcText'
import { SOON } from '../../platform/ui/pcLinks'
import { useIsPc } from '../../platform/ui/useIsPc'
import { Faq, MenuLink } from './HomePc'

const OPEN: PcKey[] = ['part', 'full', 'room', 'used', 'shop', 'hospital', 'remit', 'tips']

/** 아직 열지 않은 서비스의 안내(대표 2026-12-25: 메뉴 자리는 시안대로 두고, 누르면 '준비 중'). 가짜 가격·업체·후기는 넣지 않는다.
 *  휴대폰은 아정당 서비스 화면 순서(대표 2026-12-28): 그림 카드 → 네 칸 바로가기 → 많이 묻는 질문. */
export default function Soon() {
  const { language } = useI18n(); const x = pcText(language); const { id = '' } = useParams(); const pc = useIsPc(); const key = SOON.find((k) => k === id)
  if (pc) return <section className="soon" data-testid="soon"><h2>{key ? x(key) : ''}</h2><p><b>{x('soon')}</b></p><p className="muted">{x('soonSub')}</p><Link to="/" className="btn">{x('toHome')}</Link></section>
  return (
    <div className="mo mo-svc" data-testid="soon"><PcIconDefs />
      <section className="mo-ban"><h2>{key ? x(key) : ''}<b>{x('soon')}</b></h2><p>{x('soonSub')}</p>{key && <PcIcon id={key} />}</section>
      <section className="pc-sec"><div className="pc-hh"><h2>{x('nowOpen')}</h2></div><nav className="mo-four">{OPEN.map((k) => <MenuLink key={k} id={k} />)}</nav></section>
      <Faq />
    </div>
  )
}
