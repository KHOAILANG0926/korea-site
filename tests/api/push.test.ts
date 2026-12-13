import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/push.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const req = (o: Record<string, unknown> = {}) => ({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { messageId: 5 }, ...o })
const env = { VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv', VAPID_SUBJECT: 'mailto:ops@example.com', SUPABASE_SERVICE_ROLE_KEY: 's', VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'a' }
const fakePush = () => ({ setVapidDetails: vi.fn(), sendNotification: vi.fn(async (sub: { endpoint: string }) => { if (sub.endpoint.endsWith('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 }) }) })

describe('api/push', () => {
  beforeEach(() => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v) })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('설정 전이면 공개 열쇠·보내기 모두 503(푸시 꺼짐)', async () => {
    vi.stubEnv('VAPID_PRIVATE_KEY', '')
    let r = res(); await handler({ method: 'GET', headers: {} }, r); expect(r.code).toBe(503)
    r = res(); await handler(req(), r); expect(r.code).toBe(503)
  })
  it('GET은 공개 열쇠만 준다', async () => { const r = res(); await handler({ method: 'GET', headers: {} }, r); expect(r.body).toEqual({ publicKey: 'pub' }) })
  it('로그인·메시지 번호 검사', async () => {
    let r = res(); await handler(req({ headers: {} }), r); expect(r.code).toBe(401)
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ id: 'u1' }) })))
    r = res(); await handler(req({ body: { messageId: '5' } }), r); expect(r.code).toBe(400)
  })
  it('DB가 정한 받는 사람에게 보내고, 만료 구독(410)은 지운다', async () => {
    const f = vi.fn(async (u: string) => (u.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'u1' }) }
      : u.includes('rpc/push_targets') ? { ok: true, json: async () => [{ endpoint: 'https://p/ok', p256dh: 'k', auth: 'a', body: 'a: hi', link: '/chat/t' }, { endpoint: 'https://p/gone', p256dh: 'k', auth: 'a', body: 'a: hi', link: '/chat/t' }] }
      : { ok: true, json: async () => null }))
    vi.stubGlobal('fetch', f); const wp = fakePush(); const r = res(); await handler(req(), r, { webpush: wp as never })
    expect(r.body).toEqual({ sent: 1 })
    expect(JSON.parse((f.mock.calls.find((c) => String(c[0]).includes('rpc/push_targets')) as any)[1].body)).toEqual({ m: 5, uid: 'u1' })
    expect(JSON.parse(wp.sendNotification.mock.calls[0][1] as string)).toMatchObject({ body: 'a: hi', link: '/chat/t' })
    expect(JSON.parse((f.mock.calls.find((c) => String(c[0]).includes('rpc/push_drop')) as any)[1].body)).toEqual({ ep: 'https://p/gone' })
  })
  it('남의 메시지(DB 거절 400)는 403', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => (u.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'u1' }) } : { ok: false, status: 400 })))
    const r = res(); await handler(req(), r, { webpush: fakePush() as never }); expect(r.code).toBe(403)
  })
})
