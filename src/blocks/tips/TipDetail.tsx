import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useI18n } from '../../platform/i18n'
import { linkOf } from '../../platform/ui/pcLinks'
import { CHECKED, related, TIPS, tipText } from './data'
import './tips.css'

const GO = { hospital: ['goHospital', 'goHospitalS', '/photos/hospitals/l/d53.webp'], part: ['goPart', 'goPartS', '/photos/jobs/serving-2.webp'], full: ['goFull', 'goFullS', '/photos/jobs/factory.webp'], room: ['goRoom', 'goRoomS', '/photos/jobs/cleaning.webp'] } as const

/** 생활 꿀팁 글: 큰 사진 → 순서 → 확인한 곳 · 오른쪽에 이어지는 화면과 같이 보면 좋은 글 */
export default function TipDetail() {
  const { id } = useParams(); const { language } = useI18n(); const u = tipText(language); const x = TIPS.find((y) => y.id === id)
  useEffect(() => { window.scrollTo(0, 0) }, [id])
  if (!x) return <section className="pj tp"><Link className="tp-back" to="/tips">‹ {u.title}</Link><p className="muted" data-testid="tip-gone">{u.gone}</p></section>
  const go = x.go && GO[x.go]
  return (
    <section className="pj tp" data-testid="tip-detail">
      <Link className="tp-back" to="/tips">‹ {u.title}</Link>
      <div className="tp-two">
        <article>
          <span className="tp-k">{u[x.cat]}</span><h1>{x.title[language]}</h1>{x.src.length > 0 && <p className="tp-date">{u.date} {CHECKED}</p>}
          <img className="tp-photo" src={x.photo} alt="" />
          <ol>{x.steps.map(([h, p], i) => <li key={i}><i>{i + 1}</i><div><h2>{h[language]}</h2><p>{p[language]}</p></div></li>)}</ol>
          {x.tail && <p className="tp-tail" data-testid="tip-tail">{x.tail.text[language]} <a href={x.tail.to} target="_blank" rel="noopener">{x.tail.name}</a></p>}
          {x.src.length > 0 && <div className="tp-src" data-testid="tip-src"><b>{u.checked}</b>{x.src.map(([n, to]) => <a key={to} href={to} target="_blank" rel="noopener noreferrer" lang="ko">{n}</a>)}<p>{u.note}</p></div>}
          <p className="tp-date"><a href="/photos/tips/SOURCES.md" target="_blank" rel="noopener noreferrer">{u.photoSrc}</a></p>
        </article>
        <aside>
          {go && <Link className="tp-go" to={linkOf(x.go!)}><img src={go[2]} alt="" loading="lazy" /><div><b>{u[go[0]]}</b>{u[go[1]]}</div></Link>}
          <h3>{u.more}</h3>{related(x).map((y) => <Link key={y.id} className="tp-rel" to={`/tips/${y.id}`}><img src={y.photo} alt="" loading="lazy" /><span>{y.title[language]}</span></Link>)}
          <h3>{u.wonder}</h3><Link className="btn tp-ask" to="/qna/new">{u.ask}</Link>
        </aside>
      </div>
    </section>
  )
}
