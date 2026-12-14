import { describe, expect, it } from 'vitest'
import { readEligibility, readVisas } from './eligibilityRead.mjs'
import { eligibilityScore, eligibilityTags, rankByEligibility, viewerOf } from './eligibility'

const L = (id: string, text: string) => ({ id, attrs: (() => { const e = readEligibility(text); return e ? { eligibility: e } : {} })() as Record<string, unknown> })

describe('채용 대상 조건 판독(원문에 적힌 것만)', () => {
  it('고용24 고용허가제 칸 → 외국인 채용(고용허가제)', () => {
    expect(readEligibility('고용허가제: 내국인 구인 노력 기간 이후 고용허가제 대상 외국인 채용 예정')).toMatchObject({ level: 'foreigner', eps: true, visas: [] })
  })
  it('실제 고용24 본문 문구: 내국인 채용 안 되면 외국인 고용 예정 → 외국인 채용', () => {
    expect(readEligibility('* 내국인 채용되지 않을 시 외국인고용예정입니다.')?.level).toBe('foreigner')
  })
  it('베트남인·베트남어 명시 → 베트남인 채용, 근거 줄 보존', () => {
    expect(readEligibility('생산직 모집\n베트남인 우대')).toMatchObject({ level: 'vietnamese', evidence: ['베트남인 우대'] })
    expect(readEligibility('외국어 능력: 베트남어')?.level).toBe('vietnamese')
    expect(readEligibility('Tuyển người Việt làm nhà máy')?.level).toBe('vietnamese')
  })
  it('결혼이민자·다문화·외국 국적 동포 가능 → 외국인 채용 가능', () => {
    for (const t of ['결혼이민자 가능', '다문화가정 우대', '외국국적동포 가능', '외국인도 가능합니다']) expect(readEligibility(t)?.level, t).toBe('foreigner')
  })
  it('한국 국적·내국인만·외국인 불가 → 한국 국적 필요(외국인 문구보다 먼저)', () => {
    for (const t of ['한국 국적자만 지원 가능', '내국인만 채용', '외국인 불가', '외국인 채용 불가']) expect(readEligibility(t)?.level, t).toBe('korean_only')
    expect(readEligibility('외국인 불가\n고용허가제 대상 외국인')?.eps).toBe(false)
  })
  it('비자: 적힌 것만, 건물 호수·제품 번호는 비자가 아님', () => {
    expect(readVisas('E-9, H-2 비자 소지자 가능')).toEqual(['E-9', 'H-2'])
    expect(readVisas('F4 비자 우대 / F-5 가능')).toEqual(['F-4', 'F-5'])
    expect(readVisas('B동 F-2호 사무실')).toEqual([]); expect(readVisas('모델 E9 부품 조립')).toEqual([]); expect(readVisas('3F-2 창고')).toEqual([])
    expect(readEligibility('F-4 우대')).toMatchObject({ level: '', visas: ['F-4'] })
  })
  it('아무것도 안 적힘 → null(일반 공고), 베트남 수출 같은 말은 채용 조건이 아님', () => {
    expect(readEligibility('CNC 선반 오퍼레이터 채용\n임금: 연봉 4,200만원')).toBeNull()
    expect(readEligibility('베트남 수출 물량 증가로 생산직 모집')).toBeNull()
  })
})

describe('노출 순서 차등(빼지 않고 순서만)', () => {
  const items = [L('일반', '생산직'), L('한국국적', '한국 국적자만'), L('외국인', '외국인 채용 가능'), L('베트남', '베트남인 채용'), L('고용허가', '고용허가제: 고용허가제 대상 외국인 채용 예정'), L('F4', 'F-4 비자 우대'), L('일반2', '사무직')]
  const ids = (v: ReturnType<typeof viewerOf>) => rankByEligibility(items, v).map((x) => x.id)
  it('비회원·조건 없는 구직자: 베트남인 > 외국인 > 일반(원래 순서 유지) > 한국 국적 필요, 빠지는 공고 없음', () => {
    expect(ids(viewerOf(null))).toEqual(['베트남', '외국인', '고용허가', '일반', 'F4', '일반2', '한국국적'])
  })
  it('내 비자와 맞는 조건은 앞으로(고용허가제는 E-9·H-2와 맞음)', () => {
    expect(ids(viewerOf({ nationality: 'VN', seeker: { headline: '', visa: 'E9' } }))[1]).toBe('고용허가')
    expect(ids(viewerOf({ nationality: 'VN', seeker: { headline: '', visa: 'F-4 (재외동포)' } })).slice(0, 2)).toEqual(['베트남', 'F4'])
  })
  it('한국 국적 구직자에게 한국 국적 필요 공고는 일반 공고와 같은 순서', () => {
    const v = viewerOf({ nationality: 'KR', seeker: null })
    expect(eligibilityScore(items[1], v)).toBe(0); expect(ids(v)).toEqual(['베트남', '외국인', '고용허가', '일반', '한국국적', 'F4', '일반2'])
  })
  it('표시: 원문에 적힌 조건만', () => {
    expect(eligibilityTags(items[0])).toEqual([]); expect(eligibilityTags(items[4]).map((x) => x.key)).toEqual(['elig.eps'])
    expect(eligibilityTags(items[5])).toEqual([{ key: 'elig.visa', d: 'F-4' }]); expect(eligibilityTags(items[1]).map((x) => x.key)).toEqual(['elig.koreanOnly'])
  })
})
