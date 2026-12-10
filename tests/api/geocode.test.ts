import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/geocode.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const req = (o: Record<string, unknown> = {}) => ({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { address: '12 Nguyen Hue, Ho Chi Minh' }, ...o })
const google = (result: unknown) => vi.fn(async (u: string) => (u.includes('/auth/v1/user') ? { ok: true } : { ok: true, json: async () => result }))

describe('api/geocode', () => {
  beforeEach(() => { vi.stubEnv('GOOGLE_PLACES_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  it('키 없으면 503', async () => { vi.stubEnv('GOOGLE_PLACES_API_KEY', ''); const r = res(); await handler(req(), r); expect(r.code).toBe(503) })
  it('로그인 없으면 401', async () => { const r = res(); await handler(req({ headers: {} }), r); expect(r.code).toBe(401) })
  it('주소가 너무 짧으면 400', async () => { vi.stubGlobal('fetch', google({})); const r = res(); await handler(req({ body: { address: 'a' } }), r); expect(r.code).toBe(400) })
  it('건물·업체 수준 결과를 돌려준다', async () => {
    const f = google({ places: [{ formattedAddress: 'X', types: ['establishment', 'point_of_interest'], location: { latitude: 10.77, longitude: 106.7 } }] }); vi.stubGlobal('fetch', f)
    const r = res(); await handler(req(), r); expect(r.code).toBe(200); expect(r.body).toEqual({ lat: 10.77, lng: 106.7, formatted: 'X' })
    expect(JSON.parse((f.mock.calls[1] as any)[1].body).textQuery).toContain('Nguyen Hue')
  })
  it('도시·지역 중심 같은 대략 위치는 거절(404)', async () => {
    vi.stubGlobal('fetch', google({ places: [{ formattedAddress: 'Hanoi', types: ['locality', 'political'], location: { latitude: 21, longitude: 105.8 } }] }))
    const r = res(); await handler(req(), r); expect(r.code).toBe(404)
  })
  it('결과 없음은 404', async () => { vi.stubGlobal('fetch', google({})); const r = res(); await handler(req(), r); expect(r.code).toBe(404) })
})
