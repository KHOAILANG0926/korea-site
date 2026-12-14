import { afterEach, describe, expect, it, vi } from 'vitest'
import { kstDays, listUrl, readIds, MAX_READ, GAP_MS } from './work24.mjs'
import { unknownIds, CHECK_BATCH } from './known.mjs'
import handler from '../../api/ingest.js'
import { sourceKey } from '../../api/_lib/ingest.js'

// 대량 수집(대표 2026-12-14 「고용24 전체 채용공고 수집」): 등록일별 목록 → 이미 등록한 번호 건너뛰기 → 새 번호만 상세.
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('등록일별 목록', () => {
  it('한국 시간 기준 오늘부터 최근 날 먼저', () => {
    const now = Date.UTC(2026, 11, 14, 16, 0) // 한국 12-15 01:00
    expect(kstDays(3, now)).toEqual(['20261215', '20261214', '20261213'])
    expect(kstDays(1, Date.UTC(2026, 11, 14, 14, 59))).toEqual(['20261214']) // 한국 23:59
  })
  it('목록 주소는 그 하루만, 최신 등록순', () => {
    const u = listUrl('20261211', 7)
    expect(u).toContain('regDateStdt=20261211&regDateEndt=20261211'); expect(u).toContain('pageIndex=7'); expect(u).toContain('sortOrderBy=DESC')
  })
  it('번호만 순서대로·중복 없이, 요청 간격은 줄이지 않음', () => {
    expect(readIds('K171112612140061\nbad K171112612140061\n K180112612140044 ')).toEqual(['K171112612140061', 'K180112612140044'])
    expect(GAP_MS).toBe(1500); expect(MAX_READ).toBe(3000)
  })
})

describe('이미 등록한 번호 건너뛰기', () => {
  it('등록된 번호를 빼고 앞에서부터 n건, 묶음마다 묻는다', async () => {
    const ids = Array.from({ length: 450 }, (_, i) => `K${String(i).padStart(15, '0')}`)
    const asked: number[] = []
    const ask = async (part: string[]) => { asked.push(part.length); return part.filter((_, i) => i % 2 === 0) } // 짝수 자리는 이미 등록
    const all = await unknownIds(ids, ask)
    expect(asked).toEqual([CHECK_BATCH, CHECK_BATCH, 50]); expect(all.ids).toHaveLength(225); expect(all.known).toBe(225); expect(all.ids[0]).toBe(ids[1])
    asked.length = 0
    const some = await unknownIds(ids, ask, 10)
    expect(some.ids).toEqual(ids.filter((_, i) => i % 2 === 1).slice(0, 10)); expect(asked).toEqual([CHECK_BATCH]) // 다 채우면 더 묻지 않음
  })
})

describe('POST /api/ingest 번호 확인', () => {
  const env = () => { vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'o'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test') }
  const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
  const call = async (body: unknown, token = 't0k') => { const r = res(); await handler({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body } as any, r as any); return r }
  it('받은 번호 중 등록된 번호만 돌려주고, 등록·수정은 하지 않는다', async () => {
    env()
    const stored = [sourceKey('work24', 'K171112612140061')]
    const f = vi.fn(async (url: string, init?: any) => {
      expect(init?.method).toBeUndefined() // 읽기만
      expect(url).toContain('select=k:attrs-%3E%3Esource_key')
      return { ok: true, json: async () => stored.filter((k) => url.includes(k)).map((k) => ({ k })) }
    })
    vi.stubGlobal('fetch', f)
    const a = await call({ check: { source: 'work24', ids: ['K171112612140061', 'K180112612140044'] } })
    expect(a.code).toBe(200); expect(a.body).toEqual({ known: ['K171112612140061'] }); expect(f).toHaveBeenCalledTimes(1)
  })
  it('열쇠가 틀리면 401, 모르는 출처·이상한 번호·상한 초과는 400, 조회 실패는 502', async () => {
    env()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    expect((await call({ check: { source: 'work24', ids: ['K1'] } }, 'bad')).code).toBe(401)
    expect((await call({ check: { source: 'nope', ids: ['K1'] } })).code).toBe(400)
    expect((await call({ check: { source: 'work24', ids: ['K1,K2'] } })).code).toBe(400) // 조회식에 끼어드는 글자
    expect((await call({ check: { source: 'work24', ids: Array.from({ length: 201 }, (_, i) => `K${i}`) } })).code).toBe(400)
    expect((await call({ check: { source: 'work24', ids: [] } })).code).toBe(400)
    expect((await call({ check: { source: 'work24', ids: ['K1'] } })).code).toBe(502)
  })
})
