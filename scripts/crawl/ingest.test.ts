import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
// @ts-expect-error 서버 함수 쪽 순수 JS 모듈
import { normalizeItem, planBatch, readAlwaysOpen, readDeadline, sourceKey } from '../../api/_lib/ingest.js'

const ok = { source: 'facebook', source_id: 'p1', text: '인천 물류센터 포장 직원 모집\n월 250만원\n연락 010-1234-5678', region: '인천' }

// 시험 공고의 마감일(2026-12-26)이 지나도 결과가 같도록 날짜를 수집한 때로 고정한다
beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T03:00:00Z') }) }); afterAll(() => { vi.useRealTimers() })
describe('수집 항목 변환', () => {
  it('정상 항목은 등록물로 바뀌고 같은 글은 같은 열쇠', () => {
    const r = normalizeItem(ok)
    expect(r.row.kind).toBe('job'); expect(r.row.title).toContain('인천 물류센터'); expect(r.row.city).toBe('인천')
    expect(r.key).toBe(sourceKey('facebook', 'p1')); expect(r.row.attrs.source_key).toBe(r.key); expect(r.row.attrs.source).toBe('facebook'); expect(r.row.attrs.source_id).toBe('p1'); expect(r.row.attrs.extracted.region).toBe('인천'); expect(typeof r.row.attrs.collected_at).toBe('string')
  })
  it('고용24(공공 공고)는 외국인 채용 조건이 없거나 한국 국적 필요면 제외, 커뮤니티 글은 그대로(대표 2026-12-20)', () => {
    const g = { source: 'work24', source_id: 'K1', title: '생산직 모집', text: '포장 생산직 모집 월 250만원 연락 010-1234-5678' }
    expect(normalizeItem(g).skip).toBe('no_foreign_target')
    expect(normalizeItem({ ...g, text: `${g.text}\n한국 국적자만 지원 가능` }).skip).toBe('korean_only')
    expect(normalizeItem({ ...g, text: `${g.text}\n외국인 채용 가능` }).skip).toBeUndefined()
    expect(normalizeItem({ ...g, source: 'facebook' }).skip).toBeUndefined()
  })
  it('연락처가 없으면 제외', () => { expect(normalizeItem({ ...ok, text: '인천 물류센터 포장 직원 모집 월 250만원' }).skip).toBe('no_contact') })
  it('너무 짧거나 출처가 이상하면 제외', () => {
    expect(normalizeItem({ ...ok, text: '짧음' }).skip).toBe('too_short')
    expect(normalizeItem({ ...ok, source: 'A B' }).skip).toBe('bad_source')
    expect(normalizeItem({ ...ok, kind: 'x' }).skip).toBe('bad_kind')
  })
  it('원문 주소는 저장하지 않는다', () => { expect(JSON.stringify(normalizeItem({ ...ok, url: 'https://facebook.com/x' }).row)).not.toContain('facebook.com') })
  it('묶음 안 같은 글은 한 번만, 제외 이유를 센다', () => {
    const { rows, skipped } = planBatch([ok, ok, { ...ok, source_id: 'p2', text: '연락처 없음 글입니다 그냥' }])
    expect(rows).toHaveLength(1); expect(skipped).toEqual({ duplicate_in_batch: 1, no_contact: 1 })
  })
  it('출처가 달라도 같은 연락처·제목이면 한 건만 남긴다', () => {
    const a = { source: 'facebook', source_id: 'a1', text: '인천 공장 직원 모집 010-1234-5678', title: '인천 공장 직원 모집', company: '가나다산업', region: '인천' }
    const b = { source: 'daangn', source_id: 'z9', text: '인천 공장 직원 모집!! 연락 010 1234 5678', title: '인천 공장 직원 모집', company: '가나다산업', region: '인천' }
    const r = planBatch([a, b])
    expect(r.rows.length).toBe(1)
    expect(r.skipped.duplicate_in_batch).toBe(1)
  })
  it('같은 연락처라도 근무지역이 다르거나 회사·지역을 모르면 합치지 않는다', () => {
    const base = { source: 'facebook', text: '공장 직원 모집 010-1234-5678', title: '공장 직원 모집', company: '가나다산업' }
    expect(planBatch([{ ...base, source_id: '1', region: '인천' }, { ...base, source: 'daangn', source_id: '2', region: '부산' }]).rows.length).toBe(2)
    expect(planBatch([{ ...base, source_id: '1', company: '', region: '' }, { ...base, source: 'daangn', source_id: '2', company: '', region: '' }]).rows.length).toBe(2)
  })
})

describe('보낼 항목 파일(scripts/crawl/items) — ingest-send 워크플로가 그대로 보낸다', () => {
  const dir = resolve(__dirname, 'items'); const names = readdirSync(dir).filter((f) => f.endsWith('.json'))
  it('파일 이름은 워크플로가 받는 모양(영문 소문자·숫자·-)', () => { expect(names.length).toBeGreaterThan(0); for (const n of names) expect(n).toMatch(/^[a-z0-9][a-z0-9-]{0,60}\.json$/) })
  it.each(names)('%s: 외국인 채용 조건 없는 공고만 빠지고 나머지는 변환·마감, 원문 주소(URL)가 없음', (n) => {
    const raw = readFileSync(join(dir, n), 'utf8'); const items = JSON.parse(raw)
    expect(raw).not.toMatch(/https?:\/\//)
    const { rows, skipped, closed } = planBatch(items)
    const { no_foreign_target: general = 0, ...other } = skipped as Record<string, number>
    expect(other).toEqual({}); expect(rows).toHaveLength(items.length - general - closed.length)
    for (const r of rows) { expect(r.attrs.extracted.company).toBeTruthy(); expect(r.price).toBeTruthy(); expect(r.address).toBeTruthy() }
  })
})

describe('접수 마감일 → 게시 기간', () => {
  it('항목 칸·원문(한국어·베트남어)에서 마감일을 읽어 그날 끝(한국 시각)까지', () => {
    // 상시 채용은 원문이 그렇게 적은 것만, 아무 말 없으면 마감일 미기재(상시로 추정하지 않음)
    expect(readAlwaysOpen({}, '생산직 상시채용 문의 010-1234-5678')).toBe(true)
    expect(readAlwaysOpen({}, 'Công ty tuyển dụng thường xuyên công nhân')).toBe(true)
    expect(readAlwaysOpen({ deadline: 'always' }, '')).toBe(true)
    expect(readAlwaysOpen({}, '생산직 모집 010-1234-5678')).toBe(false)
    const none = normalizeItem({ source: 'facebook', source_id: 'n1', text: '인천 포장 직원 모집 010-1234-5678', company: '가나다' }) as any
    expect(none.row.expires_at).toBeNull(); expect(none.row.always_open).toBe(false)
    const always = normalizeItem({ source: 'facebook', source_id: 'n2', text: '인천 포장 직원 상시모집 010-1234-5678', company: '가나다' }) as any
    expect(always.row.expires_at).toBeNull(); expect(always.row.always_open).toBe(true)
    const both = normalizeItem({ source: 'facebook', source_id: 'n3', text: '상시모집 마감일: 2099.12.26 010-1234-5678', company: '가나다' }) as any
    expect(both.row.expires_at).toBe('2099-12-26T14:59:59.000Z'); expect(both.row.always_open).toBe(false)
    expect(readDeadline({ deadline: '2099-01-31' }, '')).toBe('2099-01-31T14:59:59.000Z')
    expect(readDeadline({}, '접수 마감일: 2099.12.26 (토) 24:00')).toBe('2099-12-26T14:59:59.000Z')
    expect(readDeadline({}, 'Hạn nộp hồ sơ: 05/02/2099')).toBe('2099-02-05T14:59:59.000Z')
    expect(readDeadline({}, '마감 2099-02-30')).toBe('') // 없는 날짜
    expect(readDeadline({}, '상시 모집')).toBe('')
  })
  it('마감일이 있으면 그날까지, 이미 지났으면 등록하지 않음', () => {
    const base = { source: 'worknet', source_id: 'd1', text: '포장 직원 모집 010-1234-5678\n접수 마감일: 2099.12.26' }
    expect(normalizeItem(base).row?.expires_at).toBe('2099-12-26T14:59:59.000Z')
    expect(normalizeItem({ ...base, text: '포장 직원 모집 010-1234-5678\n접수 마감일: 2020.01.01' }).skip).toBe('expired')
    expect((normalizeItem({ ...base, text: '포장 직원 모집 010-1234-5678' }).row as any).expires_at).toBeNull() // 마감일 미기재: 만들지 않음
  })
})
