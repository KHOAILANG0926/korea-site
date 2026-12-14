import { afterEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/ingest.js'

// 실제 서버 대신 가짜 DB(fetch)로 입구 전체(열쇠 확인 → 변환 → 중복 조회 → 숨김 등록)를 한 번 통과시킨다.
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const req = (items: unknown[], token = 't0k') => ({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body: { items } })
const item = { source: 'facebook', source_id: 'p1', text: '인천 남동공단 포장 직원 모집 010-1234-5678', company: '가나다산업', region: '인천' }

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('POST /api/ingest 전체 흐름', () => {
  it('열쇠가 맞으면 숨김으로 한 건 등록하고, 같은 글을 다시 보내면 등록하지 않는다', async () => {
    vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'owner-1'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    const stored: any[] = []; const patches: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (init?.method === 'POST') { stored.push(...JSON.parse(init.body)); return { ok: true } }
      if (init?.method === 'PATCH') { // 다시 수집된 글: 원문 마감일이 다를 때만 고침
        const k = /source_key=eq\.(\w+)/.exec(url)![1]; const neq = /expires_at\.neq\.([^)]+)\)/.exec(decodeURIComponent(url))![1]; const hit = stored.filter((r) => r.attrs.source_key === k && r.expires_at !== neq)
        hit.forEach((r) => { r.expires_at = JSON.parse(init.body).expires_at }); patches.push(url); return { ok: true, json: async () => hit }
      }
      const field = /attrs-%3E%3E(\w+)=in/.exec(url)![1]
      return { ok: true, json: async () => stored.filter((r) => (url as string).includes(r.attrs[field])).map((r) => ({ attrs: r.attrs })) }
    }))
    const a = res(); await handler(req([item]) as any, a as any)
    expect(a.code).toBe(200); expect(a.body.inserted).toBe(1)
    expect(stored[0].hidden).toBe(true); expect(stored[0].attrs.review).toEqual(['no_price', 'no_address']); expect(stored[0].owner_id).toBe('owner-1'); expect(stored[0].attrs.extracted.company).toBe('가나다산업')
    const b = res(); await handler(req([item]) as any, b as any)
    expect(b.body.inserted).toBe(0); expect(b.body.skipped.already_registered).toBe(1); expect(stored.length).toBe(1)
    // 원문에 마감일이 없으면 마감일을 만들지 않는다(재수집해도 그대로)
    expect(stored[0].expires_at).toBeNull(); expect(stored[0].always_open).toBe(false); expect(b.body.renewed).toBe(0); expect(patches.length).toBe(0)
    // 원문에 마감일이 새로 적히면 그 날짜를 따른다(등록자 글만, 칸은 expires_at 하나), 같은 날짜면 다시 고치지 않음
    const d = res(); await handler(req([{ ...item, deadline: '2099-03-31' }]) as any, d as any)
    expect(d.body.renewed).toBe(1); expect(patches[0]).toContain('owner_id=eq.owner-1'); expect(stored[0].expires_at).toBe('2099-03-31T14:59:59.000Z')
    const e = res(); await handler(req([{ ...item, deadline: '2099-03-31' }]) as any, e as any); expect(e.body.renewed).toBe(0)
    // 다른 출처 같은 글
    const c = res(); await handler(req([{ ...item, source: 'daangn', source_id: 'z' }]) as any, c as any)
    expect(c.body.inserted).toBe(0); expect(stored.length).toBe(1)
  })
  it('회사·급여·주소를 읽고 주소가 좌표로 확인되면 공개, 확인 못 하면 숨김', async () => {
    vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'o'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test'); vi.stubEnv('GOOGLE_PLACES_API_KEY', 'g')
    const stored: any[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (url.includes('places.googleapis.com')) { const q = JSON.parse(init.body).textQuery; return q.includes('남동대로') ? { ok: true, json: async () => ({ places: [{ location: { latitude: 37.4, longitude: 126.7 }, formattedAddress: q, types: ['establishment'] }] }) } : { ok: true, json: async () => ({ places: [{ location: { latitude: 37, longitude: 127 }, types: ['locality'] }] }) } }
      if (init?.method === 'POST') { stored.push(...JSON.parse(init.body)); return { ok: true } }
      return { ok: true, json: async () => [] }
    }))
    const text = (addr: string) => `회사명: 가나다산업\n근무지: ${addr}\n월급 250만원\n문의 010-1234-5678`
    const r = res(); await handler(req([{ source: 'facebook', source_id: 'a', text: text('인천 남동구 남동대로 123') }, { source: 'facebook', source_id: 'b', text: text('인천 어딘가') }]) as any, r as any)
    expect(r.body).toMatchObject({ inserted: 2, published: 1, hidden: 1, hidden_reasons: { location_not_found: 1 } }) // 숨김 이유별 건수(실행 요약)
    expect(stored[0].hidden).toBe(false); expect(stored[0].lat).toBe(37.4); expect(stored[0].price).toBe('월급 250만원'); expect(stored[0].attrs.extracted.company).toBe('가나다산업')
    expect(stored[1].hidden).toBe(true); expect(stored[1].lat).toBeNull() // 좌표 없음 = null(칸은 항상 있음 — 묶음 등록 칸 구성 통일); expect(stored[1].attrs.review).toEqual(['location_not_found'])
  })
  it('열쇠가 틀리면 401, 설정이 없으면 503', async () => {
    vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'o'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    const a = res(); await handler(req([item], 'bad') as any, a as any); expect(a.code).toBe(401)
    vi.stubEnv('INGEST_TOKEN', ''); const b = res(); await handler(req([item]) as any, b as any); expect(b.code).toBe(503)
  })
})
