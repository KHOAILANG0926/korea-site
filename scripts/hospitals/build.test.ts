import { describe, expect, it } from 'vitest'
import { addressHas, dayHours, langsIn, nameKey, parseCsv, roadKey, showName, showTel } from './lib.mjs'
describe('병원 자료 합치기', () => {
  it('따옴표 안 쉼표가 있는 CSV', () => expect(parseCsv('a,b\n"x, y","z""w"\n')[0]).toMatchObject({ a: 'x, y', b: 'z"w' }))
  it('영어 주소와 우리 도로명 주소를 도로·건물 번호로 맞춘다(번호가 다르면 아님)', () => {
    const k = roadKey('대구광역시 달서구 달구벌대로 1035, (신당동)')!
    expect(addressHas('1035, Dalgubeol-daero, Dalseo-gu, Daegu', k)).toBe(true); expect(addressHas('103, Dalgubeol-daero, Dalseo-gu, Daegu', k)).toBe(false)
  })
  it('시간: 0·빈칸·거꾸로 적힌 값은 모름', () => { expect(dayHours('900', '1830')).toEqual([540, 1110]); expect(dayHours('0', '0')).toBeNull(); expect(dayHours('1800', '900')).toBeNull() })
  it('보이는 이름에서 재단 이름을 뗀다', () => { expect(showName('의료법인 플러스의료재단 단원병원')).toBe('단원병원'); expect(showName('대아의료재단한도병원')).toBe('한도병원'); expect(showName('(의)성광의료재단 차여성의원')).toBe('차여성의원'); expect(showName('서울대학교병원')).toBe('서울대학교병원') })
  it('보이는 전화: 지역 번호를 붙이고 번호가 아니면 비운다', () => { expect(showTel('455-7175', '서울')).toBe('02-455-7175'); expect(showTel('1577-6622', '대구')).toBe('1577-6622'); expect(showTel('031-1', '경기')).toBe(''); expect(showTel('-2', '서울')).toBe('') })
  it('언어 글자', () => { expect(langsIn('미국/일본/베트남')).toEqual(['vi', 'en', 'ja']); expect(langsIn('')).toEqual([]) })
  it('이름 비교', () => expect(nameKey('의료법인 가나 병원(본관)')).toBe('가나병원'))
})
