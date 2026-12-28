import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { postEntriesOf, searchAll, useBlocks } from '../../platform/blocks'
import { useJobTitles } from '../../platform/listings/useJobTitles'
import { useIsPc } from '../../platform/ui/useIsPc'
import HomeMo from './HomeMo'
import HomePc from './HomePc'
import { Icon } from '../../platform/ui/icons'
import { useAsync } from '../../platform/data/provider'
import { useI18n } from '../../platform/i18n'
import { krText } from '../../platform/listings/krTerms'
import '../../platform/listings/wageMessages'
import { chipsOf, dropChip, intentSchema, isEmptyIntent, needsAi, searchByIntent, termsOf, type IntentChip, type IntentLang, type SearchIntent } from '../../platform/search/intent'

/** 메인: 폰과 PC(900px 이상)는 틀이 다르고 글·메뉴·공고는 같은 부품을 쓴다. */
export function Home() { return useIsPc() ? <HomePc /> : <HomeMo /> }

/** 통합 검색: 각 서비스 블록이 자기 결과를 낸다(BlockDef.search). 한 서비스가 실패해도 나머지는 보인다.
 *  메인 AI 검색(대표 2026-12-14): 기본 검색이 0건이거나 문장형 검색어일 때만 AI에게 '찾을 조건'을 묻고, 그 조건으로 같은 통합 검색을 다시 한다(platform/search/intent).
 *  AI를 쓸 수 없으면(한도·장애·횟수) 기본 검색 결과만 보인다. 조건 칩을 지우면 AI 없이 다시 검색한다. */
export function Search() {
  const { t, language } = useI18n(); const [p] = useSearchParams(); const q = p.get('q') ?? ''; const city = p.get('city') ?? ''; const blocks = useBlocks()
  // 지역을 골랐으면(PC 메인) 지역이 있는 등록물 서비스만 그 지역으로 찾는다
  const base = useAsync((repo) => searchAll(blocks, repo, q, undefined, city ? { kinds: blocks.flatMap((b) => (b.kinds ?? []).map((k) => k.id)), city: [city] } : undefined), [q, city, blocks.length])
  const baseHits = base.data?.sections.reduce((n, s) => n + s.hits.length, 0) ?? 0
  // AI 조건(검색어마다 한 번). 칩을 지우면 edited가 그 자리를 대신한다.
  const ai = useAsync(async (repo): Promise<{ intent: SearchIntent | null; paused: boolean }> => {
    if (!base.data || !repo.searchIntent || !needsAi(q, baseHits)) return { intent: null, paused: false }
    try { const got = await repo.searchIntent(q, intentSchema(blocks)); return { intent: got && city ? { ...got, city: [city] } : got, paused: false } }
    catch (e) { const c = (e as { code?: string; message?: string }); return { intent: null, paused: c.code === 'rate_limited' || /budget_exhausted/.test(c.message ?? '') } }
  }, [q, city, !!base.data, blocks.length])
  const [edited, setEdited] = useState<{ q: string; intent: SearchIntent } | null>(null)
  const asked = edited?.q === `${q}|${city}` ? edited.intent : ai.data?.intent ?? null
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
      <h2>{q && `“${q}”`} {city && krText(city, language)}</h2>
      {intent && !isEmptyIntent(intent) && <div className="chips" data-testid="search-intent"><span className="muted">{t('search.understood')}</span>
        {chipsOf(intent, language).map((c) => <button key={c.type + c.key + c.value} type="button" className="chip on" data-testid="intent-chip" onClick={() => setEdited({ q: `${q}|${city}`, intent: dropChip(intent, c) })}>{label(c)} ✕</button>)}
      </div>}
      {ai.loading && baseHits === 0 && <p className="muted" data-testid="search-ai-wait">{t('search.aiWait')}</p>}
      {ai.data?.paused && <p className="muted" data-testid="search-ai-paused">{t('search.aiPaused')}</p>}
      {!loading && sections.length === 0 && <p className="muted" data-testid="search-empty">{t('search.empty')}</p>}
      {(res?.failed.length ?? 0) > 0 && <p className="muted" data-testid="search-partial">{t('search.partial')}</p>}
      {sections.map(({ block, hits }) => { const to = useSmart ? more(block) : null; return <div key={block.id}><h3>{block.icon} {t(block.labelKey)}{to && <Link className="more" to={to} data-testid="search-more"> {t('home.more')} {Icon.chevron({ size: 14 })}</Link>}</h3><ul className="list">{hits.map((h) => <li key={block.id + h.id}><Link to={h.to} data-testid="search-hit">{tx(h.title)}</Link><small>{h.subtitle}</small></li>)}</ul></div> })}
    </section>
  )
}

export function PostChooser() {
  const { t } = useI18n(); const entries = postEntriesOf(useBlocks())
  return <section><h2>{t('post.choose')}</h2><div className="grid">{entries.map((e) => <Link key={e.to} className="svc" to={e.to}><span aria-hidden>{e.icon}</span>{t(e.labelKey)}</Link>)}</div></section>
}
