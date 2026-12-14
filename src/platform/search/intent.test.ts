import { describe, expect, it } from 'vitest'
import type { BlockDef } from '../blocks'
import type { Repo } from '../data/repo'
import type { Listing } from '../data/types'
import { chipsOf, dropChip, intentSchema, isEmptyIntent, needsAi, searchByIntent, termsOf, type SearchIntent } from './intent'
import { listingService } from '../listings/service'
import { fold } from '../data/searchText'

const jobs = listingService({ id: 'jobs', path: 'jobs', labelKey: 'nav.jobs' as never, icon: '💼', titleKey: 'jobs.title' as never,
  kinds: [{ id: 'job', labelKey: 'kind.job', fields: [{ key: 'visa', labelKey: 'jobs.visa' }, { key: 'wageUnit', labelKey: 'wage.unit', type: 'select', options: ['hour', 'month'] }] }] })
const living = listingService({ id: 'living', path: 'living', labelKey: 'nav.living' as never, icon: '🏠', titleKey: 'living.title' as never, kinds: [{ id: 'room', labelKey: 'kind.room' }, { id: 'used', labelKey: 'kind.used' }] })
const plazaCalls: string[] = []
const plaza: BlockDef = { id: 'plaza', path: 'plaza', labelKey: 'nav.plaza' as never, icon: '💬', routes: [], search: async (_r, q) => { plazaCalls.push(q); return q ? [{ id: 'r1', title: `방 ${q}`, to: '/plaza/r1' }] : [] } }
const L = (id: string, kind: string, title: string, city: string, attrs: Record<string, unknown> = {}) => ({ id, kind, title, desc: '', city, attrs, price: '' }) as unknown as Listing
const rows = [L('1', 'job', '부산 공장 생산직', '부산', { wageUnit: 'month' }), L('2', 'job', 'Nhà máy Busan', 'Busan', { wageUnit: 'hour' }), L('3', 'job', '서울 공장', '서울', { wageUnit: 'month' }), L('4', 'room', '부산 원룸', '부산')]
const repo = { listings: async (q: { kinds?: string[]; query?: string }) => rows.filter((l) => (!q.kinds || q.kinds.includes(l.kind)) && fold(l.title).includes(fold(q.query ?? ''))) } as unknown as Repo
const I = (x: Partial<SearchIntent>): SearchIntent => ({ kinds: [], terms: {}, city: [], attrs: {}, ...x })

describe('메인 AI 검색 — 화면 쪽', () => {
  it('AI는 0건이거나 문장형 검색어일 때만 부른다', () => {
    expect(needsAi('공장', 3)).toBe(false); expect(needsAi('공장', 0)).toBe(true)
    expect(needsAi('부산 공장 일자리', 5)).toBe(true); expect(needsAi('việc làm?', 2)).toBe(true); expect(needsAi('  ', 0)).toBe(false)
  })
  it('서버에 보내는 칸은 선택 칸(값 목록)만 — 자유 글 칸은 보내지 않는다', () => {
    expect(intentSchema([jobs, living, plaza])).toEqual([{ id: 'job', fields: [{ key: 'wageUnit', options: ['hour', 'month'] }] }, { id: 'room', fields: [] }, { id: 'used', fields: [] }])
  })
  it('한·베·영 검색어로 각각 찾아 합치고, 종류·지역·선택 칸으로 거른다(같은 글은 한 번)', async () => {
    plazaCalls.length = 0
    const i = I({ kinds: ['job'], terms: { ko: '공장', vi: 'nhà máy', en: '공장' }, city: ['부산', 'Busan'], attrs: { wageUnit: 'month' } })
    expect(termsOf(i)).toEqual(['공장', 'nhà máy'])
    const r = await searchByIntent([jobs, living, plaza], repo, i)
    expect(r.sections.map((s) => [s.block.id, s.hits.map((h) => h.id)])).toEqual([['jobs', ['1']]])
    expect(plazaCalls).toEqual([]) // 종류를 정하면 등록물이 아닌 서비스는 묻지 않는다
    const r2 = await searchByIntent([jobs, living, plaza], repo, I({ kinds: ['job'], terms: { ko: '공장', vi: 'nhà máy' }, city: ['busan', '부산'] }))
    expect(r2.sections[0].hits.map((h) => h.id).sort()).toEqual(['1', '2'])
  })
  it('검색어 없이 조건만 있으면 등록물 서비스만 조건으로 찾는다(광장에 빈 검색 안 함)', async () => {
    plazaCalls.length = 0
    const r = await searchByIntent([jobs, living, plaza], repo, I({ city: ['부산'] }))
    expect(r.sections.map((s) => [s.block.id, s.hits.map((h) => h.id)])).toEqual([['jobs', ['1']], ['living', ['4']]]); expect(plazaCalls).toEqual([])
    expect(isEmptyIntent(I({}))).toBe(true); expect((await searchByIntent([jobs], repo, I({}))).sections).toEqual([])
  })
  it('검색어까지 넣어 0건이면 검색어를 빼고 종류·지역으로 다시 찾는다(운영 사례: "부산 쪽 일자리 좀 찾아줘" → 검색어 "일자리")', async () => {
    const r = await searchByIntent([jobs, living, plaza], repo, I({ kinds: ['job'], terms: { ko: '일자리', en: 'job' }, city: ['부산'] }))
    expect(r.termDropped).toBe(true); expect(r.sections.map((s) => s.hits.map((h) => h.id))).toEqual([['1']])
    const r2 = await searchByIntent([jobs], repo, I({ kinds: ['job'], terms: { ko: '공장' }, city: ['부산'] }))
    expect(r2.termDropped).toBe(false); expect(r2.sections[0].hits.map((h) => h.id)).toEqual(['1'])
    expect((await searchByIntent([jobs], repo, I({ terms: { ko: '없는말' } }))).termDropped).toBe(false) // 다른 조건이 없으면 빼지 않음
  })
  it('칩: 화면 언어 검색어 하나로 보이고, 지우면 AI 없이 남은 조건만', () => {
    const i = I({ kinds: ['job'], terms: { ko: '공장', vi: 'nhà máy' }, city: ['부산'], attrs: { wageUnit: 'month' } })
    const cs = chipsOf(i, 'vi'); expect(cs.map((c) => c.value)).toEqual(['job', 'nhà máy', '부산', 'month'])
    expect(dropChip(i, cs[1]).terms).toEqual({}); expect(dropChip(i, cs[2]).city).toEqual([]); expect(dropChip(i, cs[3]).attrs).toEqual({}); expect(dropChip(i, cs[0]).kinds).toEqual([])
  })
})
