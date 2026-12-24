import { describe, expect, it } from 'vitest'
import { BLOCKS } from '../app/registry'
import { searchAll, popularsOf, kindDef, listingPathIn, picksOf, shortcutsOf, postEntriesOf, type BlockDef } from './blocks'
import { LANGS, translate } from './i18n'
import { listingService } from './listings/service'
import { RepoError } from './data/errors'

describe('블록 계약', () => {
  it('등록된 종류는 모두 소유 블록 주소로 이어진다', () => {
    expect(listingPathIn(BLOCKS, { id: 'x1', kind: 'job' })).toBe('/jobs/x1')
    expect(listingPathIn(BLOCKS, { id: 'x1', kind: 'room' })).toBe('/living/x1')
    expect(listingPathIn(BLOCKS, { id: 'x1', kind: 'nope' })).toBe('/')
  })
  it('바로가기·추천·등록 입구는 블록에서 모이고 순서대로 정렬된다', () => {
    const s = shortcutsOf(BLOCKS)
    expect(s.length).toBe(4)
    expect(s.map((x) => x.order)).toEqual([...s.map((x) => x.order)].sort((a, b) => a - b))
    expect(picksOf(BLOCKS).length).toBe(2)
    expect(postEntriesOf(BLOCKS).map((x) => x.to)).toEqual(['/jobs/new', '/living/new?kind=used', '/living/new?kind=room', '/living/new?kind=shop'])
    for (const p of picksOf(BLOCKS)) expect(p.newTo).toBe(`/living/new?kind=${p.kind}`)
  })
  it('블록이 낸 글자는 모든 언어에 있다', () => {
    for (const b of BLOCKS) for (const lang of LANGS) {
      const base = Object.keys(b.messages?.ko ?? {})
      for (const k of base) expect(b.messages?.[lang]?.[k] ?? translate(lang, k), `${b.id}.${k}.${lang}`).toBeTruthy()
    }
  })
  it('새 서비스는 블록 하나만 더하면 종류·바로가기·주소가 생긴다(다른 파일 수정 없음)', () => {
    const market: BlockDef = {
      id: 'market', path: 'market', labelKey: 'nav.home', icon: '🛒', routes: [],
      kinds: [{ id: 'market', labelKey: 'x', fields: [{ key: 'brand', labelKey: 'y' }] }],
      shortcuts: [{ id: 'market', to: '/market', icon: 'bag', labelKey: 'x', order: 5 }],
    }
    const all = [...BLOCKS, market]
    expect(listingPathIn(all, { id: 'a', kind: 'market' })).toBe('/market/a')
    expect(kindDef(all, 'market')?.fields?.[0].key).toBe('brand')
    expect(shortcutsOf(all)[0].id).toBe('market')
    expect(popularsOf([...all, { ...market, popular: { kinds: ['market'], titleKey: 'x', moreTo: '/market', newTo: '/market/new' } }])).toHaveLength(2)
  })
  it('등록물 서비스는 종류·글자만 선언하면 화면·검색·등록 입구가 붙는다', async () => {
    const b = listingService({ id: 'market', path: 'market', labelKey: 'nav.home', icon: '🛒', titleKey: 'x', noteKey: 'y', kinds: [{ id: 'market', labelKey: 'x' }, { id: 'swap', labelKey: 'y' }] })
    expect(b.routes.map((r) => r.path)).toEqual(['', 'new', ':id'])
    expect(b.post?.[0].to).toBe('/market/new')
    const calls: unknown[] = []
    const hits = await b.search!({ listings: async (q: unknown) => { calls.push(q); return [{ id: 'a', title: 'T', city: 'C' }] } } as never, 'q')
    expect(calls).toEqual([{ kinds: ['market', 'swap'], query: 'q' }]); expect(hits[0].to).toBe('/market/a')
    expect(listingPathIn([b], { id: 'a', kind: 'swap' })).toBe('/market/a')
  })
  it('통합 검색: 실패·지연 서비스는 빼고 나머지 결과를 준다', async () => {
    const mkb = (id: string, search: BlockDef['search']): BlockDef => ({ id, path: id, labelKey: 'nav.home', icon: 'x', routes: [], search })
    const ok = mkb('a', async () => [{ id: '1', title: 't', to: '/a/1' }])
    const empty = mkb('e', async () => [])
    const bad = mkb('b', async () => { throw new Error('x') })
    const slow = mkb('s', () => new Promise(() => undefined))
    const none = mkb('n', undefined)
    const r = await searchAll([ok, empty, bad, slow, none], {} as never, 'q', 20)
    expect(r.sections.map((x) => x.block.id)).toEqual(['a']); expect(r.failed.sort()).toEqual(['b', 's'])
  })
  it('통합 검색: 권한이 없어 못 읽는 서비스(비회원)는 실패로 알리지 않는다', async () => {
    const mkb = (id: string, search: BlockDef['search']): BlockDef => ({ id, path: id, labelKey: 'nav.home', icon: 'x', routes: [], search })
    const ok = mkb('a', async () => [{ id: '1', title: 't', to: '/a/1' }])
    const denied = mkb('d', async () => { throw new RepoError('forbidden', 'permission denied for table threads') })
    const signIn = mkb('s', async () => { throw new RepoError('not_signed_in') })
    const broken = mkb('b', async () => { throw new RepoError('unknown', 'x') })
    const r = await searchAll([ok, denied, signIn, broken], {} as never, 'q', 20)
    expect(r.sections.map((x) => x.block.id)).toEqual(['a']); expect(r.failed).toEqual(['b'])
  })
})
