import { useI18n } from '../../platform/i18n'
import { hosText } from './text'

/** 전화 통역(대표 2026-12-29 "베트남 사람이 이용할 수 있을 만한 병원이 몇 개 없어"): 통역 직원이 없는 병원도 갈 수 있게 목록·상세에 같이 둔다.
    1577-1366 다누리콜센터(성평등가족부, 24시간, 의사에게 통역 — liveinkorea.kr 안내), 1588-5644 bbb코리아(자원봉사 통역, 24시간). */
const LINES = [['1577-1366', 'ipDanuri'], ['1588-5644', 'ipBbb']] as const
export default function Interpreter() {
  const { language } = useI18n(); const x = hosText(language)
  return <div className="hs-ip" data-testid="hos-interpreter"><b>{x('ipTitle')}</b><p>{x('ipHow')}</p>
    <div>{LINES.map(([n, k]) => <a key={n} href={`tel:${n.replace('-', '')}`}><strong>{n}</strong><small>{x(k)}</small></a>)}</div></div>
}
