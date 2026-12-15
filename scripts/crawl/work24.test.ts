import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
// @ts-expect-error 수집기 쪽 순수 JS 모듈
import { parseWork24, htmlLines, jobCodeOf } from './work24.mjs'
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

describe('고용24 신규 공고 탐색', () => {
  it('목록에서 고용24 직접 등록 번호만, 나온 순서·중복 없이', async () => {
    // @ts-expect-error 순수 JS 모듈
    const { listIds } = await import('./work24.mjs')
    const html = '<a href="?wantedAuthNo=K180522612140072&x">a</a><a href="?wantedAuthNo=KJ21022612140026">외부</a><a href="?wantedAuthNo=K120122612140046">b</a><a href="?wantedAuthNo=K180522612140072">a2</a><a href="?wantedAuthNo=KEC0112612140012">외부</a>'
    expect(listIds(html)).toEqual(['K180522612140072', 'K120122612140046'])
  })
  it('시·도 짧은 이름', () => {
    const at = (addr: string) => parseWork24(lines.map((l, i, a) => (a[i - 1] === '근무 예정지' ? addr : l)), 'X').region
    expect(at('경기도 시흥시 봉우재로 65')).toBe('경기'); expect(at('서울특별시 중구 퇴계로30길 24')).toBe('서울'); expect(at('경상남도 김해시 주촌면')).toBe('경남')
    expect(at('강원특별자치도 춘천시')).toBe('강원'); expect(at('전북특별자치도 전주시')).toBe('전북'); expect(at('충청북도 청주시')).toBe('충북'); expect(at('어딘가')).toBe('')
  })
})

describe('고용24 → 채용 대상 조건(등록 입구 공통 판독)', () => {
  it('고용허가제 칸이 있는 실제 공고 → 외국인 채용(고용허가제), 근거는 원문 줄 그대로', () => {
    const r = normalizeItem(parseWork24(lines, 'K171112612140061')) as any
    expect(r.row.attrs.eligibility).toEqual({ level: 'foreigner', visas: [], eps: true, lang_vi: false, evidence: ['고용허가제: 내국인 구인 노력 기간 이후 고용허가제 대상 외국인 채용 예정'] })
    expect(r.row.attrs.visa).toBeUndefined() // 원문에 비자 이름이 없으면 비자 칸을 채우지 않음
  })
  it('외국어 능력·우대조건 칸(이 공고 표의 칸만)을 원문에 넣어 판독', () => {
    const ln = lines.map((l, i, a) => (a[i - 1] === '외국어 능력' && i > a.lastIndexOf('외국어 능력') - 1 ? '베트남어' : l))
    const it = parseWork24(ln, 'X'); expect(it.text).toContain('외국어 능력: 베트남어')
    expect((normalizeItem(it) as any).row.attrs.eligibility).toMatchObject({ level: 'foreigner', lang_vi: true }) // 베트남어 능력 ≠ 베트남인 채용(이 공고는 고용허가제라 외국인)
  })
  it('비자가 적히면 기존 비자 칸(검색 고르기 칸)에도 같은 값', () => {
    const r = normalizeItem({ source: 'facebook', source_id: 'v1', company: '가나다', text: '포장 직원\nE-9, H-2 비자 가능\n010-1234-5678' }) as any
    expect(r.row.attrs.visa).toBe('E-9, H-2'); expect(r.row.attrs.eligibility.visas).toEqual(['E-9', 'H-2'])
  })
  it('조건이 안 적힌 공고는 일반 공고(칸 없음)', () => {
    expect((normalizeItem({ source: 'facebook', source_id: 'n1', company: '가나다', text: '포장 직원 모집 010-1234-5678' }) as any).row.attrs.eligibility).toBeUndefined()
  })
  it('임금 아래 상여금 괄호 줄을 원문 그대로 본문에 남긴다(2026-12-14 실제 공고 100건 대조에서 누락 발견), 대표 금액은 그대로', () => {
    const l = readFileSync(new URL('./fixtures/work24-K180112612140044.txt', import.meta.url), 'utf8').split('\n').filter(Boolean)
    const it = parseWork24(l, 'K180112612140044')
    expect(it.price).toBe('월급 250만원 ~ 270만원')
    expect(it.text).toContain('임금: 월급 250만원 ~ 270만원 (기본급 기준 상여금 별도 : 120%)')
  })
})

describe('jobCodeOf — 공식 직종 코드(상세 화면 지원 정보의 jobsCd)', () => {
  it('6자리 코드', () => expect(jobCodeOf('var applyPopupParam = {\n jobsCd: "550102",\n cert1Cd: "6010015" }')).toBe('550102'))
  it('없으면 빈 글자', () => expect(jobCodeOf('<p>모집 직종</p>')).toBe(''))
})

describe('등록 입구 — 공식 직종 코드는 6자리 숫자만 저장', () => {
  const base = { source: 'work24', source_id: 'K180152612140019', company: '시험복지센터', job: '재가 요양보호사', text: '재가요양보호사 모집\n031-852-0909' }
  it('6자리면 extracted.job_code', () => expect((normalizeItem({ ...base, job_code: '550102' }) as any).row.attrs.extracted.job_code).toBe('550102'))
  it('아니면 저장하지 않음', () => expect((normalizeItem({ ...base, job_code: '55-01' }) as any).row.attrs.extracted.job_code).toBeUndefined())
})
