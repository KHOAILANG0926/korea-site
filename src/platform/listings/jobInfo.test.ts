import { describe, expect, it } from 'vitest'
import { companyOf, jobCategory, jobFacts } from './jobInfo'

const job = (title: string, job = '') => ({ title, attrs: { extracted: { job } } })
describe('직무 종류(대표 그림 칸)', () => {
  it('원문 직종·제목으로 고른다', () => {
    expect(jobCategory(job('기계 조작 생산직 모집', '플라스틱제품 생산기 조작원')).id).toBe('factory')
    expect(jobCategory(job('용접, 제관, 기계 설치 직원 모집')).id).toBe('weld')
    expect(jobCategory(job('주방 보조 구함')).id).toBe('food')
    expect(jobCategory(job('택배 상하차')).id).toBe('logistics')
    expect(jobCategory(job('양돈 농장 관리')).id).toBe('farm')
  })
  it('모르면 기타(지어내지 않음)', () => { expect(jobCategory(job('사무 보조')).id).toBe('other') })
  it('회사 이름은 저장된 칸만', () => { expect(companyOf({ attrs: { company: '주식회사 성원' } })).toBe('주식회사 성원'); expect(companyOf({ attrs: {} })).toBe('') })
})

describe('원문 항목 읽기', () => {
  it('고용24 원문의 항목 줄과 묶음', () => {
    const f = jobFacts('기계 조작 생산직 모집\n회사명: 주식회사 성원\n모집 인원: 1명\n고용형태: 기간의 정함이 없는 근로계약\n[근무 시간]\n08:30~17:30\n휴게 60분\n[직무내용]\n- 판지 라이닝 조작원\n전형방법: 서류, 면접')
    expect(f['모집 인원']).toBe('1명'); expect(f['고용형태']).toBe('기간의 정함이 없는 근로계약')
    expect(f['[근무 시간]']).toBe('08:30~17:30\n휴게 60분'); expect(f['[직무내용]']).toBe('- 판지 라이닝 조작원'); expect(f['전형방법']).toBe('서류, 면접')
  })
  it('항목이 없는 글은 빈 결과', () => { expect(jobFacts('그냥 설명 글입니다')).toEqual({}) })
})

import { descBlocks, phoneOf } from './jobInfo'
describe('상세요강 묶음', () => {
  it('제목 줄은 빼고 항목 표·묶음 목록·문단으로 나눈다(글자는 그대로)', () => {
    const b = descBlocks('기계 조작 생산직 모집\n회사명: 성원\n모집 인원: 1명\n[직무내용]\n- 판지 라이닝 조작원\n- 코팅지 제조원\n우대조건: 운전면허증\n기숙사 제공 가능합니다', '기계 조작 생산직 모집')
    expect(b).toEqual([
      { type: 'kv', rows: [['회사명', '성원'], ['모집 인원', '1명']] },
      { type: 'group', title: '직무내용', items: ['판지 라이닝 조작원', '코팅지 제조원'] },
      { type: 'kv', rows: [['우대조건', '운전면허증']] },
      { type: 'text', lines: ['기숙사 제공 가능합니다'] },
    ])
  })
  it('전화번호는 걸 수 있는 모양만', () => {
    expect(phoneOf({ attrs: { extracted: { contact: '031-977-9045' } } })).toBe('031-977-9045')
    expect(phoneOf({ attrs: { extracted: { contact: '이메일만' } } })).toBe('')
  })
})
