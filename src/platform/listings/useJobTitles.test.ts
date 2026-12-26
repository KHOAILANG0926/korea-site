import { describe, expect, it, vi } from 'vitest'
import { loadTitles } from './useJobTitles'

const J = (id: string, title: string) => ({ id, title, kind: 'job' }); const now = () => Promise.resolve()

describe('loadTitles — 일자리 제목 묶음 번역', () => {
  it('한글 제목만, 같은 제목은 한 번만, 받은 제목은 다시 묻지 않음', async () => {
    const ask = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((i) => [i === '1' ? '용접' : '조립', `t${i}`]))); const up = vi.fn()
    await loadTitles(ask, [J('1', '용접'), J('2', ' 용접 '), J('3', '조립'), J('4', 'Welder')], 'vi', up, now)
    expect(ask).toHaveBeenCalledTimes(1); expect(ask.mock.calls[0][0]).toHaveLength(2); expect(up).toHaveBeenCalled()
    await loadTitles(ask, [J('1', '용접'), J('3', '조립')], 'vi', up, now); expect(ask).toHaveBeenCalledTimes(1)
  })
  it('30건씩 나눠 묻는다', async () => {
    const ask = vi.fn(async (ids: string[]) => Object.fromEntries(ids.map((i) => [`공고${i}`, 'x'])))
    await loadTitles(ask, Array.from({ length: 35 }, (_, i) => J(String(i), `공고${i}`)), 'en', () => undefined, now); expect(ask.mock.calls.map((c) => c[0].length)).toEqual([30, 5])
  })
  it('한국어 화면은 베트남어 중고 글의 제목과 상태를 한 번에 묻는다', async () => {
    const ask = vi.fn(async () => ({ 'Nồi cơm điện': '전기밥솥', 'qua sử dụng': '중고' }))
    await loadTitles(ask, [{ id: 'u1', title: 'Nồi cơm điện', kind: 'used', attrs: { condition: 'qua sử dụng' } }, { id: 'u2', title: '자전거', kind: 'used' }], 'ko', () => undefined, now)
    expect(ask).toHaveBeenCalledTimes(1); expect(ask).toHaveBeenCalledWith(['u1'], 'ko')
  })
  it('빠진 제목은 한 번만 더 묻고, 그래도 없으면 다음에 열 때 다시 묻는다(실패해도 오류 없음)', async () => {
    const ask = vi.fn(async (): Promise<Record<string, string>> => { throw new Error('x') })
    await loadTitles(ask, [J('9', '도장')], 'vi', () => undefined, now); expect(ask).toHaveBeenCalledTimes(2)
    await loadTitles(ask, [J('9', '도장')], 'vi', () => undefined, now); expect(ask).toHaveBeenCalledTimes(4)
  })
})
