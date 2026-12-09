import { describe, expect, it } from 'vitest'
import { BLOCKS } from '../app/registry'
import { kindDef, listingPathIn, picksOf, shortcutsOf, postEntriesOf, type BlockDef } from './blocks'
import { LANGS, translate } from './i18n'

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
    expect(postEntriesOf(BLOCKS).length).toBeGreaterThan(0)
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
  })
})
