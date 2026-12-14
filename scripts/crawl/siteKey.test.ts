import { describe, expect, it } from 'vitest'
import { siteKey } from '../../api/_lib/siteKey.js'

describe('같은 사업장 열쇠(도로명주소 건물)', () => {
  it('실제 고용24 주소: 동·호수·층·괄호·건물 이름을 버린다', () => {
    expect(siteKey('경기도 양주시 고암길 306-40, 207동 (고암동, 주원마을)')).toBe('경기|양주시|고암길|306-40')
    expect(siteKey('경상남도 창원시 의창구 팔용로346번길 10, 대신금속 (주) (팔용동)')).toBe('경남|창원시 의창구|팔용로346번길|10')
    expect(siteKey('경기도 남양주시 진접읍 해밀예당1로 40, 601, 602호')).toBe('경기|남양주시|해밀예당1로|40')
    expect(siteKey('인천광역시 제물포구 만석부두로13번길 9 (만석동)')).toBe('인천|제물포구|만석부두로13번길|9')
    expect(siteKey('전남광주통합특별시 여수시 여수산단로 232, 3층 (월하동)')).toBe('전남|여수시|여수산단로|232')
  })
  it('같은 건물은 같은 열쇠, 다른 건물번호·다른 구는 다른 열쇠', () => {
    expect(siteKey('서울특별시 강동구 천호옛길 50, 2층 (성내동)')).toBe(siteKey('서울 강동구 천호옛길 50 3층'))
    expect(siteKey('서울특별시 강동구 천호옛길 50')).not.toBe(siteKey('서울특별시 강동구 천호옛길 52'))
    expect(siteKey('부산광역시 중구 중앙대로 10')).not.toBe(siteKey('대구광역시 중구 중앙대로 10'))
  })
  it('도로명주소 모양이 아니면 열쇠 없음(글자가 완전히 같을 때만 재사용)', () => {
    expect(siteKey('경기도 화성시 향남읍 발안리 123-4')).toBeNull()
    expect(siteKey('경기도 화성시')).toBeNull()
    expect(siteKey('부산 사상구 어딘가')).toBeNull()
    expect(siteKey('')).toBeNull()
    expect(siteKey('어딘가 모르는 곳 1')).toBeNull()
  })
})
