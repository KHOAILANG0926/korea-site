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

describe('위치 다시 찾기(지도 검색 장애로 숨긴 글)', () => {
  const env = () => { vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'o'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test'); vi.stubEnv('GOOGLE_PLACES_API_KEY', 'g') }
  const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
  it('장애로 숨긴 글만 골라 찾으면 좌표·공개, 못 찾음은 이유만 바꾸고, 또 장애면 그대로', async () => {
    env()
    const rows = [
      { id: 'a', address: '인천 남동구 남동대로 123', description: '가나다산업 포장 모집', expires_at: '2099-01-01T00:00:00Z', attrs: { source: 'work24', site_key: null, review: ['location_upstream_failed'], extracted: { company: '가나다산업', contact: '010-1234-5678' }, trust: { level: 'normal', signals: ['official_source', 'company_named', 'deadline_stated'] } } },
      { id: 'b', address: '인천 어딘가', attrs: { review: ['location_upstream_failed'] } },
      { id: 'c', address: '서울 장애로 1', attrs: { review: ['location_upstream_failed', 'no_price'] } },
      { id: 'd', address: '인천 남동구 남동대로 5', attrs: { review: ['location_upstream_failed'], trashed: { reason: '중복' } } }, // 휴지통 글: 다시 찾지 않음
      { id: 'e', address: '인천 남동구 남동대로 7', updated_at: 'stale', attrs: { review: ['location_upstream_failed'] } }, // 읽은 뒤 직원이 고친 글: 덮어쓰지 않음
    ].map((x) => ({ updated_at: '2026-12-15T00:00:00.000001+00:00', ...x }))
    const patches: any[] = []; let pickUrl = ''
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (url.includes('places.googleapis.com')) {
        const q = JSON.parse(init.body).textQuery
        if (q.includes('장애')) return { ok: false, status: 429 }
        return q.includes('남동대로') ? { ok: true, json: async () => ({ places: [{ location: { latitude: 37.4, longitude: 126.7 }, types: ['establishment'] }] }) } : { ok: true, json: async () => ({ places: [] }) }
      }
      if (url.includes('address_points')) return init?.method === 'POST' ? { ok: true } : { ok: true, json: async () => [] }
      if (init?.method === 'PATCH') { const stale = url.includes('updated_at=eq.stale'); if (!stale) patches.push({ url, body: JSON.parse(init.body) }); return { ok: true, json: async () => (stale ? [] : [{ id: 'x' }]) } }
      pickUrl = url; return { ok: true, json: async () => rows }
    }))
    const r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t0k' }, body: { retry: { limit: 10 } } } as any, r as any)
    expect(decodeURIComponent(pickUrl)).toContain('owner_id=eq.o&hidden=is.true&lat=is.null&attrs->review=cs.["location_upstream_failed"]')
    expect(r.body.retry).toMatchObject({ picked: 5, located: 1, published: 1, not_found: 1, still_failed: 2, upstream: { 'google:429': 1 } }) // 장애 응답 번호(한도 초과 등)
    expect(patches).toHaveLength(2)
    expect(patches[0].body).toMatchObject({ lat: 37.4, lng: 126.7, hidden: false, attrs: { review: [], geo: 'search', geo_src: 'google' } })
    expect(patches[0].body.attrs.trust).toEqual({ level: 'high', signals: ['official_source', 'company_named', 'address_located', 'deadline_stated'] }) // 위치를 찾으면 신뢰도 다시 계산
    expect(patches[0].url).toContain('hidden=is.true&lat=is.null') // 그사이 관리자가 바꾼 글은 건드리지 않음
    expect(patches[0].url).toContain(`updated_at=eq.${encodeURIComponent('2026-12-15T00:00:00.000001+00:00')}`) // 읽은 뒤 바뀐 글은 덮어쓰지 않음(동시 수정)
    expect(patches.some((p) => p.url.includes('id=eq.d'))).toBe(false) // 휴지통 글은 건드리지 않음
    expect(patches[1].body).toEqual({ attrs: { review: ['location_not_found'] } }); expect(patches[1].body.hidden).toBeUndefined()
  })
  it('진척이 없으면 멈춘다(모두 또 장애)', async () => {
    const { retryAll } = await import('./retry.mjs')
    const seq = [{ picked: 50, located: 10, not_found: 0, still_failed: 40 }, { picked: 50, located: 0, not_found: 0, still_failed: 50 }, { picked: 50, located: 5 }]
    let i = 0; const t = await retryAll(async () => seq[i++])
    expect(i).toBe(2); expect(t).toMatchObject({ picked: 100, located: 10, still_failed: 90 })
  })
})
