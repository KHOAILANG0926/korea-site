import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { isGone, recheckItems, GONE } from './work24.mjs'
import { openIdsUrl, pickRotating } from './open-ids.mjs'

describe('공개 중인 고용24 공고 다시 확인', () => {
  it('고용24의 "상세 내역이 없습니다" 문구일 때만 없어짐(출처 마감)으로 본다', () => {
    expect(isGone(`<script>msgStr = '${GONE}.';</script>`)).toBe(true)
    expect(isGone('<html>채용정보 상세 … 접수 마감일 채용시까지</html>')).toBe(false)
    expect(isGone('')).toBe(false)
  })
  it('접수 마감 시간이 지나 상세 대신 알림창만 주는 화면도 출처 마감으로 본다(2026-12-15 운영 실제 화면)', () => {
    expect(isGone(readFileSync(new URL('./fixtures/work24-closed.html', import.meta.url), 'utf8'))).toBe(true)
  })
  it('없어진 공고는 출처 마감 항목, 읽힌 공고는 그대로 보낸다', () => {
    const it1 = { source: 'work24', source_id: 'K1', title: 'a' }
    expect(recheckItems([{ id: 'K1', it: it1 }, { id: 'K2', gone: true }])).toEqual({ items: [it1, { source: 'work24', source_id: 'K2', status: 'closed' }] })
  })
  it('한 번에 절반 넘게 없어지면 출처 장애로 보고 아무것도 마감하지 않는다', () => {
    const r = recheckItems([{ id: 'K1', gone: true }, { id: 'K2', gone: true }, { id: 'K3', gone: true }, { id: 'K4', it: { title: 'x' } }])
    expect(r.abort).toMatch(/3\/4/); expect(r).not.toHaveProperty('items')
    expect(recheckItems([{ id: 'K1', gone: true }, { id: 'K2', gone: true }, { id: 'K3', it: {} }, { id: 'K4', it: {} }]).items).toHaveLength(4) // 절반은 그대로 진행
  })
  it('공개 조회 주소: 고용24 공고 번호만 읽고, 한 번에 n건을 실행 시각마다 돌아가며 고른다', () => {
    expect(openIdsUrl('https://p.supabase.co/\n')).toBe('https://p.supabase.co/rest/v1/listings?select=sid:attrs-%3E%3Esource_id&attrs-%3E%3Esource=eq.work24&kind=eq.job&order=id.asc&limit=1000')
    const ids = ['K1000000000A', 'K1000000000B', 'K1000000000C', 'K1000000000D', 'K1000000000E', 'bad', 'K1000000000A']
    expect(pickRotating(ids, 2, 0)).toEqual(['K1000000000A', 'K1000000000B'])
    expect(pickRotating(ids, 2, 1)).toEqual(['K1000000000C', 'K1000000000D'])
    expect(pickRotating(ids, 2, 2)).toEqual(['K1000000000E', 'K1000000000A'])
    expect(pickRotating(ids, 10, 5)).toHaveLength(5)
  })
})
