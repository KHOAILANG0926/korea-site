// 메인 AI 검색(대표 2026-12-14) — 화면 쪽 순수 함수. AI는 '찾을 조건'만 내고(api/search-intent.js), 결과는 기존 통합 검색(searchAll → DB)이 낸다.
// AI는 필요할 때만 부른다: 기본 검색이 0건이거나, 문장형 검색어(낱말 3개 이상·물음표)일 때. 짧은 낱말 검색은 기본 검색만(AI 0번).
// 조건 칩을 지울 때는 AI를 다시 부르지 않고 남은 조건으로 다시 검색한다.
import { searchAll, type BlockDef, type SearchHit } from '../blocks'
import type { Repo } from '../data/repo'
import { fold } from '../data/searchText'

export type IntentLang = 'ko' | 'vi' | 'en'
export interface SearchIntent { kinds: string[]; terms: Partial<Record<IntentLang, string>>; city: string[]; attrs: Record<string, string> }
export interface IntentSchemaKind { id: string; fields: { key: string; options: string[] }[] }
export type IntentChip = { type: 'kind' | 'term' | 'city' | 'attr'; key: string; value: string }

/** AI를 부를지: 기본 검색이 0건이거나 문장형 검색어 */
export const needsAi = (q: string, hits: number) => { const s = q.trim(); return !!s && (hits === 0 || s.split(/\s+/).length >= 3 || /[?？]/.test(s)) }

/** 서버에 보내는 서비스 칸 목록: 종류와 선택 칸(정해진 값 목록이 있는 칸)만. 자유 글 칸·숫자 칸은 AI 조건으로 거르지 않는다. */
export const intentSchema = (blocks: BlockDef[]): IntentSchemaKind[] => blocks.flatMap((b) => b.kinds ?? []).map((k) => ({
  id: k.id, fields: (k.fields ?? []).filter((f) => f.type === 'select' && f.options?.length).map((f) => ({ key: f.key, options: [...f.options!] })),
}))

/** 검색어 묶음(한·베·영, 뜻이 같은 것) — 글자가 같은 것은 한 번만 */
export const termsOf = (i: SearchIntent): string[] => { const seen = new Set<string>(); return Object.values(i.terms).filter((t): t is string => !!t && !seen.has(fold(t)) && !!seen.add(fold(t))) }
export const isEmptyIntent = (i: SearchIntent) => !i.kinds.length && !termsOf(i).length && !i.city.length && !Object.keys(i.attrs).length

/** 조건으로 통합 검색: 언어별 검색어마다 묻고 합친다(같은 글은 한 번). 검색어가 없으면 종류가 있는 서비스(등록물)만 조건으로 묻는다.
 *  검색어까지 넣어 0건이고 다른 조건(종류·지역·칸)이 있으면 검색어를 빼고 한 번 더 찾는다(termDropped — 화면은 검색어 칩을 뺀다). AI를 다시 부르지 않는다. */
export async function searchByIntent(blocks: BlockDef[], repo: Repo, i: SearchIntent, timeoutMs = 8000): Promise<{ sections: { block: BlockDef; hits: SearchHit[] }[]; failed: string[]; termDropped: boolean }> {
  const r = await searchOnce(blocks, repo, i, timeoutMs)
  const rest = { ...i, terms: {} }
  if (!r.sections.length && termsOf(i).length && !isEmptyIntent(rest)) { const r2 = await searchOnce(blocks, repo, rest, timeoutMs); if (r2.sections.length) return { ...r2, termDropped: true } }
  return { ...r, termDropped: false }
}
async function searchOnce(blocks: BlockDef[], repo: Repo, i: SearchIntent, timeoutMs: number) {
  if (isEmptyIntent(i)) return { sections: [] as { block: BlockDef; hits: SearchHit[] }[], failed: [] as string[] }
  const terms = termsOf(i); const opts = { kinds: i.kinds, city: i.city, attrs: i.attrs }
  const runs = terms.length ? terms.map((t) => searchAll(blocks, repo, t, timeoutMs, opts)) : [searchAll(blocks.filter((b) => b.kinds?.length), repo, '', timeoutMs, opts)]
  const parts = await Promise.all(runs)
  const by = new Map<string, { block: BlockDef; hits: SearchHit[] }>(); const failed = new Set<string>()
  for (const p of parts) {
    p.failed.forEach((f) => failed.add(f))
    for (const s of p.sections) { const cur = by.get(s.block.id) ?? { block: s.block, hits: [] }; for (const h of s.hits) if (!cur.hits.some((x) => x.id === h.id)) cur.hits.push(h); by.set(s.block.id, cur) }
  }
  const sections = blocks.flatMap((b) => (by.get(b.id) ? [by.get(b.id)!] : []))
  return { sections, failed: [...failed].filter((f) => !by.has(f)) }
}

/** 화면에 보이는 '이해한 조건' 칩. 검색어는 화면 언어 것 하나로 보인다. */
export function chipsOf(i: SearchIntent, lang: string): IntentChip[] {
  const term = i.terms[lang as IntentLang] || termsOf(i)[0]
  return [
    ...i.kinds.map((k) => ({ type: 'kind' as const, key: k, value: k })),
    ...(term ? [{ type: 'term' as const, key: 'term', value: term }] : []),
    ...(i.city.length ? [{ type: 'city' as const, key: 'city', value: i.city[0] }] : []),
    ...Object.entries(i.attrs).map(([key, value]) => ({ type: 'attr' as const, key, value })),
  ]
}
/** 칩 하나를 뺀 조건(AI 다시 안 부름) */
export function dropChip(i: SearchIntent, c: IntentChip): SearchIntent {
  if (c.type === 'kind') return { ...i, kinds: i.kinds.filter((k) => k !== c.key) }
  if (c.type === 'term') return { ...i, terms: {} }
  if (c.type === 'city') return { ...i, city: [] }
  const attrs = { ...i.attrs }; delete attrs[c.key]; return { ...i, attrs }
}
