import { describe, expect, it } from 'vitest'
import { fold, matchesQuery, tokens } from './searchText'

describe('searchText', () => {
  it('베트남어 성조와 대소문자를 무시한다', () => {
    expect(fold('Hà Nội Đường')).toBe('ha noi duong')
    expect(matchesQuery('Nhân viên bán hàng · Hà Nội', 'ha noi')).toBe(true)
    expect(matchesQuery('Nhân viên bán hàng', 'NHAN vien')).toBe(true)
  })
  it('낱말이 하나라도 없으면 찾지 않는다', () => { expect(matchesQuery('Hà Nội', 'ha noi seoul')).toBe(false) })
  it('한글은 그대로 비교한다', () => {
    expect(fold('서울 원룸')).toBe('서울 원룸')
    expect(matchesQuery('서울 강남 원룸', '강남 원룸')).toBe(true)
    expect(matchesQuery('서울 강남 원룸', '부산')).toBe(false)
  })
  it('빈 검색어는 모두 찾고, 특수문자·중복은 정리한다', () => {
    expect(matchesQuery('아무 글', '  ')).toBe(true)
    expect(tokens('a, a (b)% *')).toEqual(['a', 'b'])
  })
})
