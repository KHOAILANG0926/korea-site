import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import handler, { toVndRates, CURRENCIES, SOURCE_URL } from '../../api/rates-refresh.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const SRC = { result: 'success', time_last_update_utc: 'Sat, 13 Dec 2026 00:02:31 +0000', rates: { USD: 1, KRW: 1400, VND: 26000, JPY: 150 } }

function fake(o: { last?: string | null; src?: unknown } = {}) {
  const calls: string[] = []; const saved: any[] = []
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    calls.push(u)
    if (u.includes('/rest/v1/exchange_rates')) return { ok: true, json: async () => (o.last ? [{ updated_at: o.last }] : []) }
    if (u === SOURCE_URL) return { ok: true, json: async () => (o.src === undefined ? SRC : o.src) }
    if (u.includes('save_exchange_rates')) { saved.push(JSON.parse(init.body)); return { ok: true, json: async () => 3 } }
    return { ok: false }
  }))
  return { calls, saved }
}

describe('api/rates-refresh', () => {
  beforeEach(() => { vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's'); vi.stubEnv('CRON_SECRET', '') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('USD 기준 환율로 1 통화당 동을 계산(KRW·VND 필수)', () => {
    expect(toVndRates(SRC)).toEqual({ USD: 26000, KRW: 18.571429, JPY: 173.333333 })
    expect(toVndRates({ ...SRC, rates: { USD: 1, KRW: 1400 } })).toBeNull()
    expect(toVndRates({ ...SRC, rates: { USD: 1, VND: 26000 } })).toBeNull()
    expect(toVndRates({ result: 'error' })).toBeNull()
  })
  it('하루 지난 환율이면 받아서 서버 열쇠로 저장', async () => {
    const s = fake({ last: new Date(Date.now() - 25 * 3600e3).toISOString() }); const r = res(); await handler({ headers: {} }, r)
    expect(r.code).toBe(200); expect(s.saved[0].r.KRW).toBe(18.571429); expect(s.saved[0].src).toBe('ExchangeRate-API 13 Dec 2026')
  })
  it('20시간 안에 갱신했으면 외부 요청 없음(여러 번 불러도 하루 1번)', async () => {
    const s = fake({ last: new Date(Date.now() - 3600e3).toISOString() }); const r = res(); await handler({ headers: {} }, r)
    expect(r.body).toEqual({ skipped: 'fresh' }); expect(s.calls).not.toContain(SOURCE_URL)
  })
  it('출처 응답이 이상하면 저장하지 않음(어제 값 유지)', async () => {
    const s = fake({ src: { result: 'success', rates: { USD: 1 } } }); const r = res(); await handler({ headers: {} }, r)
    expect(r.code).toBe(502); expect(s.saved).toEqual([])
  })
  it('CRON_SECRET이 있으면 예약 실행의 열쇠만 받음', async () => {
    vi.stubEnv('CRON_SECRET', 'c'); fake(); let r = res(); await handler({ headers: {} }, r); expect(r.code).toBe(401)
    r = res(); await handler({ headers: { authorization: 'Bearer c' } }, r); expect(r.code).toBe(200)
  })
  it('통화 목록은 급여 화면(wage.ts)의 나라별 통화와 같다', () => {
    const src = readFileSync(new URL('../../src/platform/listings/wage.ts', import.meta.url), 'utf8')
    const m = [...src.matchAll(/[A-Z]{2}: '([A-Z]{3})'/g)].map((x) => x[1]).filter((c) => c !== 'VND')
    expect([...CURRENCIES].sort()).toEqual([...new Set(m)].sort())
    expect(JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).crons).toContainEqual({ path: '/api/rates-refresh', schedule: '17 1 * * *' })
  })
})
