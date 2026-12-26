import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateKeyPairSync, sign } from 'node:crypto'
import handler from '../../api/ingest.js'
// @ts-expect-error 서버 함수 쪽 순수 JS 모듈
import { AUDIENCE, senderSource } from '../../api/_lib/senderToken.js'

// GitHub 신분증(OIDC) 확인: 정해진 저장소·master·워크플로의 서명만 통과하고, 통과해도 facebook 새 일자리 등록만 된다.
const good = generateKeyPairSync('rsa', { modulusLength: 2048 }); const evil = generateKeyPairSync('rsa', { modulusLength: 2048 })
const now = () => Math.floor(Date.now() / 1000)
const claims = () => ({ iss: 'https://token.actions.githubusercontent.com', aud: AUDIENCE, exp: now() + 300, nbf: now() - 5, repository: 'KHOAILANG0926/jobi-app', ref: 'refs/heads/master', job_workflow_ref: 'KHOAILANG0926/jobi-app/.github/workflows/korea-fb-research.yml@refs/heads/master' })
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
const token = (over: object = {}, key = good.privateKey, alg = 'RS256') => { const h = `${b64({ alg, kid: 'k1' })}.${b64({ ...claims(), ...over })}`; return `${h}.${sign('RSA-SHA256', Buffer.from(h), key).toString('base64url')}` }
let stored: any[] = []
beforeEach(() => {
  stored = []
  vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'o'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
    if (url.endsWith('/.well-known/jwks')) return { ok: true, json: async () => ({ keys: [{ ...good.publicKey.export({ format: 'jwk' }), kid: 'k1' }] }) }
    if (init?.method === 'POST') { stored.push(...JSON.parse(init.body)); return { ok: true } }
    return { ok: true, json: async () => [] }
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
const post = async (body: unknown, t = token()) => { const r: any = {}; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; await handler({ method: 'POST', headers: { authorization: `Bearer ${t}` }, body } as any, r); return r }
const item = { source: 'facebook', source_id: 'j1', job: '홀서빙', region: '서울', address: '효창공원역', text: 'Quán ở 효창공원역 cần tuyển 홀 010-1234-5678' }

describe('GitHub 신분증', () => {
  it('맞는 신분증만 통과', async () => { expect(await senderSource(token())).toBe('facebook') })
  it('다른 저장소·가지·워크플로·받는 곳·발급처, 시간 지남, 서명 틀림, 다른 서명 방식은 거절', async () => {
    const bad = [token({ repository: 'x/jobi-app' }), token({ ref: 'refs/heads/dev' }), token({ job_workflow_ref: claims().job_workflow_ref.replace('korea-fb-research', 'other') }), token({ aud: 'other' }), token({ iss: 'https://evil.example.com' }), token({ exp: now() - 1 }), token({ nbf: now() + 600 }), token({}, evil.privateKey), token({}, good.privateKey, 'none'), 'a.b.c', '']
    for (const t of bad) expect(await senderSource(t)).toBe('')
    expect((await post({ items: [item] }, bad[0])).code).toBe(401)
  })
  it('facebook 일자리·중고 등록·마감만 되고 다른 출처(마감 포함)·번호 확인·위치 다시 찾기는 403', async () => {
    expect((await post({ items: [item] })).body).toMatchObject({ inserted: 1, published: 1 }); expect(stored).toHaveLength(1)
    for (const body of [{ items: [{ ...item, source: 'work24' }] }, { items: [{ source: 'work24', source_id: 'a', status: 'closed' }] }, { items: [{ ...item, status: 'open' }] }, { items: [{ ...item, kind: 'room' }] }, { check: { source: 'facebook', ids: ['a'] } }, { retry: { limit: 1 } }]) expect((await post(body)).code).toBe(403)
    expect(stored).toHaveLength(1)
    expect((await post({ items: [{ ...item, source_id: 'u1', kind: 'used', price: '50k', contact: '010-1234-5678', text: 'Pass tủ lạnh 50k 010-1234-5678' }] })).body).toMatchObject({ inserted: 1, published: 1 })
  })
})
