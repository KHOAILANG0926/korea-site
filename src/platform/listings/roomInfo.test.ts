import { describe, expect, it } from 'vitest'
import { areaCounts, areaGroup, areaOf, floorText, manText, photoFirst, photosOf, roomPriceText, roomVnd } from './roomInfo'

const deal = (k: string) => (k === 'jeonse' ? '전세' : '월세')
describe('방 표시 글', () => {
  it('가격 한 줄: 월세 보증금/월세, 전세, 금액 칸 없으면 적힌 글', () => {
    expect(roomPriceText({ attrs: { deposit: 300, rent: 35 }, price: '' }, deal)).toBe('월세 300/35')
    expect(roomPriceText({ attrs: { rent: 28 }, price: '' }, deal)).toBe('월세 0/28')
    expect(roomPriceText({ attrs: { deal: 'jeonse', deposit: 4000 }, price: '' }, deal)).toBe('전세 4,000')
    expect(roomPriceText({ attrs: {}, price: '30만' }, deal)).toBe('30만')
    expect(manText(12000)).toBe('1억 2,000')
  })
  it('층은 숫자만 적혀도 말로, 직접 적은 글은 그대로', () => {
    expect(['ko', 'vi', 'en'].map((l) => floorText('floor', '4', l))).toEqual(['4층', 'Tầng 4', 'Floor 4'])
    expect([floorText('floor', '반지하', 'ko'), floorText('floor', undefined, 'ko'), floorText('size', '4', 'ko')]).toEqual([null, null, null])
  })
  it('동 환산은 환율이 있을 때만', () => {
    expect(roomVnd({ attrs: { deposit: 300, rent: 35 }, price: '' }, [], 'vi')).toEqual({ deposit: null, rent: null })
    expect(roomVnd({ attrs: { rent: 35 }, price: '' }, [{ currency: 'KRW', vndPerUnit: 19.5, source: 'x', updatedAt: 0 }], 'vi').rent).toContain('6.825.000')
  })
  it('동네 이름과 건수', () => {
    expect(areaOf({ address: '경기 안산시 단원구 원곡동 1', city: '경기' })).toBe('안산시')
    expect(areaOf({ address: '서울 관악구 신림동', city: '서울' })).toBe('서울 관악구')
    expect(areaOf({ address: '', city: '경북' })).toBe('경북')
    expect(areaCounts([{ address: '경기 안산시 a', city: '경기' }, { address: '경기 안산시 b', city: '경기' }, { address: '', city: '' }])).toEqual([['안산시', 2]])
  })
  it('구만 있는 큰 도시는 버튼 하나로', () => {
    expect(areaOf({ address: '서울특별시 관악구 신림동 103', city: '서울' })).toBe('서울 관악구'); expect(areaOf({ address: '인천시 부평구 장제로 62', city: '인천' })).toBe('인천 부평구')
    expect(areaCounts([{ address: '화곡역', city: '서울' }, { address: '서울특별시 관악구 신림동', city: '서울' }, { address: '인천시 부평구 장제로 62', city: '인천' }, { address: '충북 청주시 흥덕구 복대동', city: '충북' }])).toEqual([['서울', 2], ['인천', 1], ['청주시', 1]])
    expect(areaGroup({ address: '수원시 영통구 a', city: '경기' })).toBe('수원시 영통구')
  })
  it('같은 날은 사진 있는 글 먼저, 날짜 순서는 그대로', () => {
    const at = (s: string) => Date.parse(`${s}+09:00`); const l = (id: string, s: string, imageUrl: string | null) => ({ id, createdAt: at(s), imageUrl, attrs: {} })
    expect(photoFirst([l('a', '2026-12-27T15:00:00', null), l('b', '2026-12-27T14:00:00', 'x'), l('c', '2026-12-27T13:00:00', null), l('d', '2026-12-26T20:00:00', 'x')]).map((x) => x.id)).toEqual(['b', 'a', 'c', 'd'])
  })
  it('사진 묶음: 여러 장 → 그대로, 예전 글은 한 장', () => {
    expect(photosOf({ attrs: { images: ['a', 'b'] }, imageUrl: 'a' })).toEqual(['a', 'b'])
    expect(photosOf({ attrs: {}, imageUrl: 'x' })).toEqual(['x'])
    expect(photosOf({ attrs: {}, imageUrl: null })).toEqual([])
  })
})
