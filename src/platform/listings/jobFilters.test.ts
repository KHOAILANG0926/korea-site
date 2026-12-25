import { describe, expect, it } from 'vitest'
import type { Listing } from '../data/types'
import { NO_PICKS, pickJobs, togglePick } from './jobFilters'

const J = (id: string, title: string, attrs: object, desc = '') => ({ id, title, desc, attrs }) as unknown as Listing
const L = [
  J('a', '홀서빙 – 미금역', { employ: 'part', facts: { v: 1, kind: '홀서빙', korean: 'basic' }, eligibility: { level: 'vietnamese', visas: [], lang_vi: false, eps: false } }),
  J('b', '공장 생산 – 화성시', { employ: 'full', facts: { v: 1, kind: '공장 생산' }, eligibility: { level: 'foreigner', visas: ['F-4'], lang_vi: false, eps: false } }),
  J('c', '주방 조리 – 잠실역', { facts: { v: 1, kind: '주방 조리', korean: 'high' } }),
]
const me = { nationality: 'VN', visas: [] as string[] }
const ids = (p: typeof NO_PICKS, v = me) => pickJobs(L, p, v).map((l) => l.id).join('')

describe('PC 일자리 고르는 칸', () => {
  it('아무것도 안 고르면 모두', () => expect(ids(NO_PICKS)).toBe('abc'))
  it('같은 묶음은 하나라도, 묶음끼리는 모두 맞아야', () => {
    expect(ids({ ...NO_PICKS, korean: ['basic', 'high'] })).toBe('ac')
    expect(ids({ ...NO_PICKS, korean: ['basic', 'high'], fit: ['vietnamese'] })).toBe('a')
  })
  it('근무 형태가 안 적힌 공고는 정규로 넣지 않는다', () => { expect(ids({ ...NO_PICKS, work: ['full'] })).toBe('b'); expect(ids({ ...NO_PICKS, work: ['part'] })).toBe('a') })
  it('내 비자: 적어 둔 비자와 맞는 공고만', () => { expect(ids({ ...NO_PICKS, fit: ['visa'] })).toBe(''); expect(ids({ ...NO_PICKS, fit: ['visa'] }, { nationality: 'VN', visas: ['F-4'] })).toBe('b') })
  it('다시 누르면 풀린다', () => expect(togglePick(togglePick(NO_PICKS, 'cat', 'food'), 'cat', 'food')).toEqual(NO_PICKS))
})
