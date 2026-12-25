import { describe, expect, it } from 'vitest'
import { descRest, companyOf, jobCategory, jobFacts, mobileOf, smsLink, translatedFacts, workTime } from './jobInfo'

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

describe('상세요강 중복 줄 빼기', () => {
  const o = '제목\n회사명: 성원\n[직무내용]\n- 포장\n고용허가제: 외국인 채용 예정'
  it('위에 보인 항목만 빼고 나머지는 그대로', async () => {
    expect(descRest(o, ['회사명', '임금'])).toBe('제목\n[직무내용]\n- 포장\n고용허가제: 외국인 채용 예정')
    expect(descRest(o, ['회사명'], 'Tiêu đề\nCông ty: Seongwon\n[Công việc]\n- Đóng gói\nEPS: có')).toBe('Tiêu đề\n[Công việc]\n- Đóng gói\nEPS: có')
    expect(descRest(o, ['회사명'], 'Tiêu đề\nCông ty: Seongwon')).toBe('Tiêu đề\nCông ty: Seongwon')
  })
})

describe('알바(시간제)·근무시간', () => {
  const L = (title: string, desc: string) => ({ title, desc, attrs: {} })
  it('고용형태 시간(선택)제·제목의 알바는 알바, 시급만으로는 알바가 아님', async () => {
    const { isPartTime } = await import('./jobInfo')
    expect(isPartTime(L('재가요양보호사', '고용형태: 기간의 정함이 없는 근로계약(시간(선택)제)'))).toBe(true)
    expect(isPartTime(L('주말 카페 알바', '고용형태: 기간의 정함이 없는 근로계약'))).toBe(true)
    expect(isPartTime(L('Quán phở tuyển nhân viên làm thêm', ''))).toBe(true)
    expect(isPartTime(L('Quán thịt nướng cần tuyển 홀', 'có thể đk làm thêm'))).toBe(false) // 본문의 '시간제 취업 허가' 안내는 알바 표시가 아님
    expect(isPartTime({ ...L('서빙', ''), attrs: { employ: 'part' } })).toBe(true); expect(isPartTime({ ...L('알바 모집', ''), attrs: { employ: 'full' } })).toBe(false)
    expect(isPartTime(L('생산직', '임금: 시급 10,320원 이상\n고용형태: 기간의 정함이 없는 근로계약'))).toBe(false)
  })
  it('글에 안 적혀 있으면 하는 일과 급여로 나눈다: 가게 일은 알바, 공장·월급제는 직장(대표 2026-12-25)', async () => {
    const { isPartTime } = await import('./jobInfo')
    const F = (kind: string, unit?: string) => ({ title: `${kind} – 강남역`, desc: '', attrs: { facts: { v: 1, kind, pay: unit ? { unit, min: 1 } : undefined } } })
    expect(['홀서빙', '주방 조리', '식당 직원'].map((k) => isPartTime(F(k)))).toEqual([true, true, true]); expect(isPartTime(F('주방 보조', 'hour'))).toBe(true)
    expect(isPartTime(F('주방 조리', 'month'))).toBe(false); expect(isPartTime(F('공장 생산', 'hour'))).toBe(false); expect(isPartTime(F('농장'))).toBe(false)
    expect(isPartTime(F('직원 모집', 'hour'))).toBe(true); expect(isPartTime(F('직원 모집', 'month'))).toBe(false); expect(isPartTime(F('직원 모집'))).toBe(false)
    expect(isPartTime(L('Phục vụ quán ăn – 금천구청', ''))).toBe(true)
  })
  it('근무시간: 근무시간 칸 → 본문 첫 시간 범위, 없으면 빈 글자 / 근무 요일', async () => {
    const { workDays } = await import('./jobInfo')
    expect(workTime('근무시간: 09:00~18:00\n▣근무시간: (13:00~16:00)')).toBe('09:00~18:00')
    expect(workTime('* 4등급\n* 9:30-12:30 주3회')).toBe('09:30~12:30')
    expect(workTime('주간 근무')).toBe('')
    expect(workTime('09시~18시 근무, 4대보험')).toBe('09:00~18:00')
    expect(workTime('[근무 시간]\n(오전) 8시 00분 ~ (오후) 5시 00분')).toBe('08:00~17:00')
    expect(workTime('[근무 시간]\n(오전) 8시 00분 ~ (오후) 5시 00분\n(오후)19시30분 ~ (오전) 5시 30분\n[직무내용]\n- 가공')).toBe('08:00~17:00, 19:30~05:30')
    expect(workTime('9시~6시 근무')).toBe('9시~6시')
    expect(workTime('하루 3시간 ~ 4시간')).toBe('')
    expect(workDays('근무형태: 주 5일 근무')).toBe('주 5일')
  })
})

describe('급여 범위 같은 값', () => {
  it('두 끝이 같으면 한 번만, 다르면 그대로', async () => {
    const { samePay } = await import('./WageText')
    expect(samePay('시급 10,320원 ~ 10,320원')).toBe('시급 10,320원'); expect(samePay('월 250만원 ~ 300만원')).toBe('월 250만원 ~ 300만원'); expect(samePay('시급 10,320원 이상')).toBe('시급 10,320원 이상')
  })
})

describe('workTime — 오전·오후가 붙은 시각(실제 공고 사례)', () => {
  it('오전 09:30 ~오전 12:30', () => expect(workTime('근무시간 :\n오전 09:30 ~오전 12:30 (시간조정 +30분 가능합니다.)')).toBe('09:30~12:30'))
  it('오후는 24시간 표기', () => expect(workTime('오후 1:00~오후 6:00')).toBe('13:00~18:00'))
})

describe('translatedFacts — 번역된 상세요강의 값을 원래 항목에 맞춘다(대표 2026-12-18 베트남어 메인)', () => {
  const ko = '회사명: 주식회사 성원\n근무형태: 주 5일 근무\n\n[직무내용]\n판지 라이닝 조작원\n전형방법: 서류, 면접'
  const vi = 'Tên công ty: Công ty Seongwon\nHình thức làm việc: Làm 5 ngày/tuần\n[Nội dung công việc]\nVận hành máy lót bìa\nPhương thức tuyển chọn: Hồ sơ, phỏng vấn'
  it('줄이 맞으면 한국어 항목 이름 → 번역 값', () => expect(translatedFacts(ko, vi)).toEqual({ 회사명: 'Công ty Seongwon', 근무형태: 'Làm 5 ngày/tuần', 전형방법: 'Hồ sơ, phỏng vấn' }))
  it('줄 수가 다르면 비움(원문 그대로 씀, 지어내지 않음)', () => expect(translatedFacts(ko, vi + '\nThêm dòng')).toEqual({}))
  it('베트남어 항목도 표로 읽는다(성조 글자)', () => expect(jobFacts(vi)['Hình thức làm việc']).toBe('Làm 5 ngày/tuần'))
})

describe('문자 연락(대표 2026-12-20)', () => {
  it('문자는 휴대폰 번호만, 한국어 문의 문장을 채움', () => {
    expect(mobileOf('031-977-9045')).toBe('')
    expect(mobileOf('010-1234-5678')).toBe('01012345678')
    expect(decodeURIComponent(smsLink('01012345678', '생산직 모집'))).toContain('「생산직 모집」')
  })
})

it('상세요강: 원문 첫 줄이 제목이면 번역문에서도 첫 줄을 뺀다', () => {
  expect(descRest('용접원 모집\n임금: 월급\n일해요', ['임금'], 'Tuyển thợ hàn\nLương: tháng\nLàm việc', '용접원 모집')).toBe('Làm việc')
  expect(descRest('다른 줄\n일해요', [], 'Dòng khác\nLàm việc', '용접원 모집')).toBe('Dòng khác\nLàm việc')
})
