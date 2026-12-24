import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { picksOf, popularsOf, postEntriesOf, shortcutsOf, searchAll, useBlocks, useListingImage, useListingPath, type PickDef } from '../../platform/blocks'
import ErrorBoundary from '../../platform/ui/ErrorBoundary'
import { useFavorites } from '../../platform/listings/useFavorites'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import { rankByEligibility, viewerOf } from '../../platform/listings/eligibility'
import type { Listing } from '../../platform/data/types'
import { DESIGN } from '../../platform/theme/designAssets'
import LangCountry from '../../platform/ui/LangCountry'
import { useFitBar } from '../../platform/ui/useFitBar'
import { Icon } from '../../platform/ui/icons'
import { useAsync, useSession } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import { krText } from '../../platform/listings/krTerms'
import '../../platform/listings/wageMessages'
import { chipsOf, dropChip, intentSchema, isEmptyIntent, needsAi, searchByIntent, termsOf, type IntentChip, type IntentLang, type SearchIntent } from '../../platform/search/intent'

const ASSET = DESIGN.mainBackdrop

function JobCard({ l, title, fav, onFav, to }: { l: Listing; title: string; fav: boolean; onFav: () => void; to: string }) {
  const img = useListingImage()(l); const { t, language } = useI18n()
  return (
    <div className="jcard" data-testid="home-job">
      <Link to={to} className="jlink">
        <div className="jphoto" style={img ? { backgroundImage: `url(${img})` } : undefined}>{!img && Icon.briefcase({ size: 30 })}</div>
        <b>{title}</b><small>{Icon.pin({ size: 12 })} {krText(l.city, language) || '—'}</small>
      </Link>
      <div className="jfoot"><em className={language === 'ko' ? undefined : 'jpay-s'}>{krText(l.price || '', language) || (l.kind === 'job' ? t('wage.none') : '')}</em><button type="button" className={`heart${fav ? ' on' : ''}`} aria-pressed={fav} aria-label="favorite" data-testid="home-job-fav" onClick={onFav}>{Icon.heart({ size: 20 })}</button></div>
    </div>
  )
}

/** '지금 인기 있는' 영역: 블록이 popular로 알린 종류의 최신 등록물 3개 + 빈 자리. */
function PopularSection({ def }: { def: ReturnType<typeof popularsOf>[number] }) {
  const { t } = useI18n(); const fav = useFavorites(); const pathOf = useListingPath(); const { me } = useSession()
  const jobs = useAsync((r) => r.listings({ kinds: def.kinds }), [def.kinds.join()])
  // 목록 화면과 같은 차등(채용 대상 조건)으로 앞 3개를 고른다
  const list = rankByEligibility(jobs.data ?? [], viewerOf(me)).slice(0, 3); const none = list.length === 0 && !jobs.loading; const tx = useJobTitles(list)
  return (
    <>
      <div className="sec-h"><h2>{t(def.titleKey)}</h2><Link to={def.moreTo}>{t('home.more')} {Icon.chevron({ size: 14 })}</Link></div>
      <div className="jrow" data-testid={none ? 'home-jobs-empty' : undefined}>
        {list.map((l) => <JobCard key={l.id} l={l} title={tx(l.title)} to={pathOf(l)} fav={fav.has(l.id)} onFav={() => { void fav.toggle(l.id).catch(() => undefined) }} />)}
        {Array.from({ length: 3 - list.length }, (_, i) => (
          <Link key={`slot${i}`} to={def.newTo} className="jcard jslot" aria-label={t('home.firstPost')}>
            <div className="jphoto">{Icon.briefcase({ size: 30 })}</div>
            <small>{list.length === 0 && i === 0 ? t('home.noJobs') : ''}</small>
            <span className="jslot-cta">+ {t('nav.post')}</span>
          </Link>
        ))}
      </div>
    </>
  )
}

function RecCard({ pick }: { pick: PickDef }) {
  const { t, language } = useI18n(); const pathOf = useListingPath()
  const item = useAsync((r) => r.listings({ kinds: [pick.kind] }), [pick.kind]).data?.[0]; const imageOf = useListingImage(); const img = item ? imageOf(item) : null
  return (
    <div className={`rcard rcard--${pick.tone}${img ? ' has-img' : ''}`} style={img ? { backgroundImage: `url(${img})` } : undefined} data-testid="home-rec">
      {!item && <Link to={pick.newTo} className="rnew" data-testid="home-rec-new">+ {t('home.firstPost')}</Link>}
      <Link to={item ? pathOf(item) : pick.to} className="rlabel">{Icon[pick.icon]({ size: 26 })}<span><b>{item ? item.title : t(pick.labelKey)}</b><small>{item ? `${krText(item.city, language)} · ${krText(item.price, language)}` : t(pick.subKey)}</small></span></Link>
    </div>
  )
}

export function Home() {
  const { t, language, country } = useI18n(); const nav = useNavigate(); const { me } = useSession(); const blocks = useBlocks(); const [q, setQ] = useState(''); const [note, setNote] = useState('')
  const unread = useAsync(async (r) => (me ? (await r.notices()).filter((n) => !n.read).length : 0), [me?.id]).data ?? 0
  const bar = useFitBar(language === 'vi' ? 2 : 0, [language, country, !!me])
  const go = (v: string) => { if (v.trim()) nav(`/search?q=${encodeURIComponent(v.trim())}`) }
  const voice = () => {
    const SR = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition
    if (!SR) { setNote(t('home.voiceNo')); return }
    const r = new SR(); r.lang = language === 'vi' ? 'vi-VN' : language === 'en' ? 'en-US' : 'ko-KR'
    r.onresult = (e: any) => { const v = e.results?.[0]?.[0]?.transcript ?? ''; setQ(v); go(v) }
    r.onerror = () => setNote(t('home.voiceNo')); r.start()
  }
  const menus = shortcutsOf(blocks).map((m) => ({ ...m, icon: Icon[m.icon]({ size: 30 }), label: t(m.labelKey) }))
  const populars = popularsOf(blocks); const picks = picksOf(blocks)
  return (
    <div className="home">
      <section className="hero" style={ASSET ? { backgroundImage: `url(${ASSET})` } : undefined}>
        <Link to="/plaza" className="plaza-hit" aria-label={t('nav.plaza')} data-testid="svc-plaza" />
        <div className="bubbles" aria-hidden="true">{(['b1', 'b2', 'b3'] as const).map((k, i) => <span key={k} className={`bubble bubble-${i + 1}`} data-testid="plaza-bubble">{t(`home.${k}`)}</span>)}</div>
        <div className="hero-top">
          <div className="hero-bar" ref={bar}>
            <LangCountry className="pills" />
            <div className="hero-right">
              <Link to="/notices" className="bell round" aria-label={t('nav.notices')}>{Icon.bell({ size: 22 })}{unread > 0 && <i className="dot" data-testid="unread-badge" />}</Link>
              {!me && <Link to="/auth" className="login-pill" data-testid="home-login">{t('auth.login')}</Link>}
              <Link to="/finance" className="remit" data-testid="svc-finance">{Icon.swap({ size: 20 })} {t('nav.remit')}</Link>
            </div>
          </div>
          <h1 className="ask">{t('home.ask')}</h1>
          <form className="sbar" onSubmit={(e) => { e.preventDefault(); go(q) }}>
            <span className="s-ic">{Icon.search({ size: 22 })}</span>
            <input data-testid="home-search" placeholder={t('home.ph')} value={q} onChange={(e) => setQ(e.target.value)} />
            <button type="button" className="ic" aria-label={t('home.voice')} data-testid="home-voice" onClick={voice}>{Icon.mic({ size: 24 })}</button>
            <button className="sr-only" data-testid="home-search-btn">{t('home.search')}</button>
          </form>
          {note && <p className="hero-note" data-testid="home-note">{note}</p>}
          <div className="menus">{menus.map((m) => <Link key={m.id} to={m.to} className="menu" data-testid={`menu-${m.id}`}><span className={`mi mi-${m.id}`}>{m.icon}</span>{m.label}</Link>)}</div>
        </div>
      </section>
      <section className="sheet">
        {populars.map((p) => <ErrorBoundary key={p.titleKey + p.moreTo}><PopularSection def={p} /></ErrorBoundary>)}
        {picks.length > 0 && <ErrorBoundary>
          <div className="sec-h"><h2>{t('home.recommend')}</h2><Link to={picks[0].to.split('?')[0]}>{t('home.more')} {Icon.chevron({ size: 14 })}</Link></div>
          <div className="rrow">{picks.map((p) => <RecCard key={p.id} pick={p} />)}</div>
        </ErrorBoundary>}
      </section>
    </div>
  )
}

/** 통합 검색: 각 서비스 블록이 자기 결과를 낸다(BlockDef.search). 한 서비스가 실패해도 나머지는 보인다.
 *  메인 AI 검색(대표 2026-12-14): 기본 검색이 0건이거나 문장형 검색어일 때만 AI에게 '찾을 조건'을 묻고, 그 조건으로 같은 통합 검색을 다시 한다(platform/search/intent).
 *  AI를 쓸 수 없으면(한도·장애·횟수) 기본 검색 결과만 보인다. 조건 칩을 지우면 AI 없이 다시 검색한다. */
export function Search() {
  const { t, language } = useI18n(); const [p] = useSearchParams(); const q = p.get('q') ?? ''; const blocks = useBlocks()
  const base = useAsync((repo) => searchAll(blocks, repo, q), [q, blocks.length])
  const baseHits = base.data?.sections.reduce((n, s) => n + s.hits.length, 0) ?? 0
  // AI 조건(검색어마다 한 번). 칩을 지우면 edited가 그 자리를 대신한다.
  const ai = useAsync(async (repo): Promise<{ intent: SearchIntent | null; paused: boolean }> => {
    if (!base.data || !repo.searchIntent || !needsAi(q, baseHits)) return { intent: null, paused: false }
    try { return { intent: await repo.searchIntent(q, intentSchema(blocks)), paused: false } }
    catch (e) { const c = (e as { code?: string; message?: string }); return { intent: null, paused: c.code === 'rate_limited' || /budget_exhausted/.test(c.message ?? '') } }
  }, [q, !!base.data, blocks.length])
  const [edited, setEdited] = useState<{ q: string; intent: SearchIntent } | null>(null)
  const asked = edited?.q === q ? edited.intent : ai.data?.intent ?? null
  const smart = useAsync((repo) => (asked ? searchByIntent(blocks, repo, asked) : Promise.resolve(null)), [JSON.stringify(asked), blocks.length])
  const intent = asked
  // AI 조건 결과가 있으면 그것, 없으면 기본 검색(검색어 낱말이 모두 든 글 — 조건을 빼지 않은 결과) 그대로. 둘 다 0건이면 0건과 조건 칩을 보이고,
  // 조건을 스스로 빼서 넓히지 않는다(대표 2026-12-14) — 사람이 칩을 지울 때만 넓어진다.
  const useSmart = !!intent && !isEmptyIntent(intent) && !!smart.data && (smart.data.sections.length > 0 || baseHits === 0)
  const res = useSmart ? smart.data! : base.data
  const sections = res?.sections ?? []
  const tx = useJobTitles(sections.flatMap((s) => s.hits).flatMap((h) => (h.kind ? [{ id: h.id, title: h.title, kind: h.kind }] : [])))
  const loading = base.loading || (ai.loading && baseHits === 0) || (!!intent && smart.loading && baseHits === 0)
  const label = (c: IntentChip) => (c.type === 'kind' ? t(blocks.flatMap((b) => b.kinds ?? []).find((k) => k.id === c.value)?.labelKey ?? c.value) : c.type === 'attr' ? t(`${blocks.flatMap((b) => b.kinds ?? []).flatMap((k) => k.fields ?? []).find((f) => f.key === c.key)?.labelKey ?? c.key}.${c.value}`) : c.value)
  const more = (b: (typeof sections)[number]['block']) => { if (!b.kinds?.length) return null; const term = intent ? (intent.terms[language as IntentLang] || termsOf(intent)[0] || '') : q; const kind = intent?.kinds.find((k) => b.kinds!.some((x) => x.id === k)); const s = new URLSearchParams(); if (term) s.set('q', term); if (kind && b.kinds.length > 1) s.set('kind', kind); return `/${b.path}${s.toString() ? `?${s}` : ''}` }
  return (
    <section>
      <h2>“{q}”</h2>
      {intent && !isEmptyIntent(intent) && <div className="chips" data-testid="search-intent"><span className="muted">{t('search.understood')}</span>
        {chipsOf(intent, language).map((c) => <button key={c.type + c.key + c.value} type="button" className="chip on" data-testid="intent-chip" onClick={() => setEdited({ q, intent: dropChip(intent, c) })}>{label(c)} ✕</button>)}
      </div>}
      {ai.loading && baseHits === 0 && <p className="muted" data-testid="search-ai-wait">{t('search.aiWait')}</p>}
      {ai.data?.paused && <p className="muted" data-testid="search-ai-paused">{t('search.aiPaused')}</p>}
      {!loading && sections.length === 0 && <p className="muted" data-testid="search-empty">{t('search.empty')}</p>}
      {(res?.failed.length ?? 0) > 0 && <p className="muted" data-testid="search-partial">{t('search.partial')}</p>}
      {sections.map(({ block, hits }) => { const to = useSmart ? more(block) : null; return <div key={block.id}><h3>{block.icon} {t(block.labelKey)}{to && <Link className="more" to={to} data-testid="search-more"> {t('home.more')} {Icon.chevron({ size: 14 })}</Link>}</h3><ul className="list">{hits.map((h) => <li key={block.id + h.id}><Link to={h.to} data-testid="search-hit">{h.kind === 'job' ? tx(h.title) : h.title}</Link><small>{h.subtitle}</small></li>)}</ul></div> })}
    </section>
  )
}

export function PostChooser() {
  const { t } = useI18n(); const entries = postEntriesOf(useBlocks())
  return <section><h2>{t('post.choose')}</h2><div className="grid">{entries.map((e) => <Link key={e.to} className="svc" to={e.to}><span aria-hidden>{e.icon}</span>{t(e.labelKey)}</Link>)}</div></section>
}
