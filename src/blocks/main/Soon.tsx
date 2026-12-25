import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../../platform/i18n'
import { pcText, type PcKey } from '../../platform/ui/pcText'
import { SOON } from '../../platform/ui/pcLinks'

/** 아직 열지 않은 서비스의 안내(대표 2026-12-25: 메뉴 자리는 시안대로 두고, 누르면 '준비 중'). 가짜 가격·업체·후기는 넣지 않는다. */
export default function Soon() {
  const { language } = useI18n(); const x = pcText(language); const { id = '' } = useParams()
  return <section className="soon" data-testid="soon"><h2>{SOON.includes(id as PcKey) ? x(id as PcKey) : ''}</h2><p><b>{x('soon')}</b></p><p className="muted">{x('soonSub')}</p><Link to="/" className="btn">{x('toHome')}</Link></section>
}
