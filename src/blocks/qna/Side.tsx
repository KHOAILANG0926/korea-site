import { Link } from 'react-router-dom'
import { useAsync } from '../../platform/data/provider'
import type { QnaTopic } from '../../platform/data/types'
import { useI18n } from '../../platform/i18n'
import { linkOf } from '../../platform/ui/pcLinks'
import { qnaText } from './text'
import { useQnaTexts } from './useQnaTexts'

const CARDS = { hosp: ['hospital', 'hospS', '/photos/hospitals/l/d48.webp'], part: ['part', 'partS', '/photos/jobs/serving-2.webp'], tips: ['tips', 'tipsS', '/photos/tips/subway.webp'] } as const
export type SideCard = keyof typeof CARDS
export const Card = ({ id }: { id: SideCard }) => { const { language } = useI18n(); const x = qnaText(language); const [to, sub, img] = CARDS[id]; return <Link className="qa-card" to={linkOf(to)}><img src={img} alt="" loading="lazy" /><div><b>{x(id)}</b>{x(sub)}</div></Link> }

/** 오른쪽 질문 묶음: 답을 기다리는 질문 / 같은 주제의 비슷한 질문. 없으면 칸을 만들지 않는다. */
export function Others({ topic, skip }: { topic?: QnaTopic; skip?: string }) {
  const { language } = useI18n(); const x = qnaText(language); const r = useAsync((repo) => repo.questions({ topic, open: !topic, perPage: 5 }), [topic])
  const rows = (r.data?.rows ?? []).filter((q) => q.id !== skip).slice(0, 4); const { tr } = useQnaTexts(rows.map((q) => q.id), rows.map((q) => q.title))
  return rows.length ? <div className="qa-others"><h3>{x(topic ? 'similar' : 'open')}</h3>{rows.map((q) => <Link key={q.id} to={`/qna/${q.id}`}>{tr(q.title)}</Link>)}</div> : null
}
