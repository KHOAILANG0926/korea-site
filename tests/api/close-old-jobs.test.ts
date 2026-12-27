import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import handler from '../../api/close-old-jobs.js'
import { KEEP_DAYS, isStale, postedOn } from '../../api/_lib/stale.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString()
const row = (id: string, created: number, posted?: number) => ({ id, created_at: ago(created), updated_at: `u-${id}`, attrs: { source: 'facebook', source_type: 'community', facts: { v: 1 }, ...(posted === undefined ? {} : { posted_on: ago(posted).slice(0, 10) }) } })

let asked = ''; let patched: { url: string; body: any }[] = []
function fake(rows: unknown, conflict = '') {
  patched = []
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    const url = decodeURIComponent(u)
    if (init?.method !== 'PATCH') { asked = url; return rows ? { ok: true, json: async () => rows } : { ok: false } }
    if (conflict && url.includes(`id=eq.${conflict}&`)) return { ok: true, json: async () => [] }
    patched.push({ url, body: JSON.parse(init.body) }); return { ok: true, json: async () => [{}] }
  }))
}
const run = async (headers = {}) => { const r = res(); await handler({ headers } as any, r); return r }

describe('api/close-old-jobs — 오래된 모임 글 일자리 자동 마감', () => {
  beforeEach(() => { vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's'); vi.stubEnv('INGEST_OWNER_ID', 'owner-1'); vi.stubEnv('CRON_SECRET', '') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('올라온 날(없으면 등록한 날)부터 14일이 지난 글만 지금 마감하고 표시를 남김(다른 칸은 그대로, 지우지 않음)', async () => {
    fake([row('old', 15), row('new', 13), row('posted-old', 9, 16), row('reposted', 30, 3)])
    const r = await run(); expect(r.code).toBe(200); expect(r.body).toEqual({ keep_days: 14, open: 4, closed: 2, failed: 0 })
    expect(patched.map((p) => /[?&]id=eq\.([\w-]+)/.exec(p.url)![1])).toEqual(['old', 'posted-old'])
    const { body } = patched[0]; expect(Object.keys(body).sort()).toEqual(['attrs', 'expires_at']); expect(Date.parse(body.expires_at)).toBeLessThanOrEqual(Date.now())
    expect(body.attrs).toEqual({ source: 'facebook', source_type: 'community', facts: { v: 1 }, auto_closed: body.expires_at })
  })
  it('대상은 수집 등록자의 모임 일자리 중 마감일·상시가 없는 글뿐(고용24·직접 등록·마감일 적힌 글 제외) — 고칠 때도 같은 조건과 읽은 시각을 확인', async () => {
    fake([row('old', 20)]); await run()
    for (const c of ['kind=in.(job,used,room)', 'attrs->>source_type=eq.community']) expect(asked).toContain(c)
    for (const c of ['owner_id=eq.owner-1', 'expires_at=is.null', 'always_open=is.false']) { expect(asked).toContain(c); expect(patched[0].url).toContain(c) }
    expect(patched[0].url).toContain('updated_at=eq.u-old')
  })
  it('읽은 뒤 바뀐 글은 건드리지 않고 실패로 알림, 조회 실패도 알림', async () => {
    fake([row('a', 20), row('b', 20)], 'a'); let r = await run(); expect(r.code).toBe(502); expect(r.body).toMatchObject({ closed: 1, failed: 1 })
    fake(null); r = await run(); expect(r.code).toBe(502)
  })
  it('CRON_SECRET이 있으면 예약 실행만, 매일 한 번 예약', async () => {
    vi.stubEnv('CRON_SECRET', 'c'); fake([]); expect((await run()).code).toBe(401); expect((await run({ authorization: 'Bearer c' })).code).toBe(200)
    expect(JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')).crons).toContainEqual({ path: '/api/close-old-jobs', schedule: '43 18 * * *' })
  })
  it('날짜 판정: 실제 날짜만, 앞날·없는 날짜는 등록한 날로', () => {
    const now = Date.parse('2027-01-20T00:00:00Z')
    expect(postedOn('2027-01-06', now)).toBe('2027-01-06'); for (const v of ['2027-02-30', '2028-01-01', '6/1', null]) expect(postedOn(v, now)).toBe('')
    expect(KEEP_DAYS).toBe(14); expect(isStale({ attrs: { posted_on: '2027-01-06' } }, now)).toBe(true); expect(isStale({ attrs: { posted_on: '2027-01-07' } }, now)).toBe(false)
    expect(isStale({ attrs: { posted_on: '2028-01-01' }, created_at: '2027-01-19T00:00:00Z' }, now)).toBe(false); expect(isStale({}, now)).toBe(false)
  })
})
