import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
// @ts-expect-error 수집기 쪽 순수 JS 모듈
import { parseWork24, htmlLines } from './work24.mjs'
// @ts-expect-error 서버 함수 쪽 순수 JS 모듈
import { normalizeItem } from '../../api/_lib/ingest.js'

// 실제 고용24 상세 화면(2026-12-14 수집, 구인인증번호 K171112612140061)의 줄 — 화면 구조가 바뀌면 이 시험이 먼저 깨진다.
const lines = readFileSync(new URL('./fixtures/work24-K171112612140061.txt', import.meta.url), 'utf8').split('\n').filter(Boolean)

describe('원문 모집 기간 글자', () => {
  it('충원시까지·채용시까지는 상시가 아니고 글자 그대로, 날짜는 날짜로, 상시는 상시로', () => {
    const fill = normalizeItem({ source: 'facebook', source_id: 'p1', company: '가나다', text: '포장 직원 모집\n모집 기간: 충원시까지\n010-1234-5678' }) as any
    expect(fill.row.always_open).toBe(false); expect(fill.row.expires_at).toBeNull(); expect(fill.row.attrs.period_text).toBe('충원시까지')
    const date = normalizeItem({ source: 'facebook', source_id: 'p2', company: '가나다', text: '포장 직원\n접수 마감일: 2099.12.26\n010-1234-5678' }) as any
    expect(date.row.attrs.period_text).toBeUndefined(); expect(date.row.expires_at).toBe('2099-12-26T14:59:59.000Z')
    const always = normalizeItem({ source: 'facebook', source_id: 'p3', company: '가나다', text: '포장 직원 상시모집 010-1234-5678' }) as any
    expect(always.row.always_open).toBe(true); expect(always.row.attrs.period_text).toBeUndefined()
  })
})

describe('고용24 수집기', () => {
  it('원문과 같은 값: 회사·급여·근무지·직무·연락처·모집 기간', () => {
    const it = parseWork24(lines, 'K171112612140061')
    expect(it).toMatchObject({ source: 'work24', source_id: 'K171112612140061', title: '송암정밀 CNC 선반 오퍼레이터 채용', company: '송암정밀', price: '연봉 4,200만원 ~ 4,300만원', address: '충청북도 청주시 청원구 오창읍 후기길 41, 송암정밀', region: '충북', job: 'CNC 선반 조작원(NC 선반 조작원)', contact: '043-217-0844', deadline: '' })
    expect(it.text).toContain('접수 마감일: 채용시까지')
    expect(it.text).toContain('전형방법: 서류, 면접'); expect(it.text).toContain('고용허가제: 내국인 구인 노력 기간 이후 고용허가제 대상 외국인 채용 예정')
    expect(JSON.stringify(it)).not.toMatch(/https?:\/\/|work24\.go\.kr/) // 원문 주소를 넣지 않음
  })
  it('등록 입구 변환: 수집기 칸이 없어도 원문 글만으로 같은 값을 읽는다(공통 판독)', () => {
    const it = parseWork24(lines, 'K171112612140061')
    const r = normalizeItem({ source: 'work24', source_id: it.source_id, text: it.text })
    expect(r.row.attrs.extracted).toMatchObject({ company: '송암정밀', address: '충청북도 청주시 청원구 오창읍 후기길 41, 송암정밀', price: '연봉 4,200만원 ~ 4,300만원', job: 'CNC 선반 조작원(NC 선반 조작원)' })
    // '채용시까지'는 상시가 아니다 — 원문 글자 그대로 보존(상시·날짜로 바꾸지 않음)
    expect(r.row.always_open).toBe(false); expect(r.row.expires_at).toBeNull(); expect(r.row.attrs.period_text).toBe('채용시까지')
  })
  it('날짜 마감은 그 날짜로, 태그·스크립트는 지운다', () => {
    const d = parseWork24(lines.map((l, i, a) => (a[i - 1] === '접수 마감일' ? '2026-12-31' : l)), 'X')
    expect(d.deadline).toBe('2026-12-31')
    expect(parseWork24(lines.map((l, i, a) => (a[i - 1] === '접수 마감일' ? '상시채용' : l)), 'X').deadline).toBe('always')
    expect(htmlLines('<p>가&amp;나</p><script>x()</script><b> 다  라 </b>')).toEqual(['가&나', '다 라'])
  })
})
