import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { textHash } from '../../api/listing-translate.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const ID = '11111111-2222-3333-4444-555555555555'
const req = (body: Record<string, unknown> = { listingId: ID, to: 'vi' }, headers: Record<string, string> = { authorization: 'Bearer tok' }) => ({ method: 'POST', headers, body })

// 가짜 서버: 로그인 확인·등록물 읽기(회원 권한)·번역 저장 표(해시+언어)·AI. AI 호출 횟수를 센다.
function fake(row: { title: string; description: string } | null = { title: '창고 포장', description: '월 250만원' }) {
  const store = new Map<string, { body: string | null; cid: string }>(); let n = 0; const ai: string[] = []; const reads: string[] = []
  const f = vi.fn(async (u: string, init?: any) => {
    if (u.includes('/auth/v1/user')) return { ok: true, json: async () => ({ id: 'u1' }) }
    if (u.includes('/rest/v1/listings')) { reads.push(init?.headers?.Authorization); return { ok: true, json: async () => (row ? [row] : []) } }
    if (u.includes('api.anthropic.com')) { const t = JSON.parse(init.body).messages[0].content; ai.push(t); return { ok: true, json: async () => ({ content: [{ type: 'text', text: `VI:${t}` }] }) } }
    const a = JSON.parse(init.body); const k = `${a.h}:${a.l}`
    if (u.includes('claim_text_translation')) { const s = store.get(k); if (s?.body) return { ok: true, json: async () => ({ status: 'done', body: s.body }) }; if (s) return { ok: true, json: async () => ({ status: 'busy' }) }; const cid = `c${n++}`; store.set(k, { body: null, cid }); return { ok: true, json: async () => ({ status: 'claimed', claim_id: cid }) } }
    if (u.includes('save_text_translation')) { const s = store.get(k)!; if (s.cid === a.cid && !s.body) s.body = a.b; return { ok: true, json: async () => true } }
    if (u.includes('release_text_translation')) { store.delete(k); return { ok: true, json: async () => null } }
    return { ok: false }
  })
  vi.stubGlobal('fetch', f); return { store, ai, reads }
}

describe('api/listing-translate', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('설정이 없으면 503, 로그인 없으면 401, 형식이 틀리면 400', async () => {
    fake(); let r = res(); await handler(req({ listingId: ID, to: 'vi' }, {}), r); expect(r.code).toBe(401)
    r = res(); await handler(req({ listingId: 'x', to: 'vi' }), r); expect(r.code).toBe(400)
    r = res(); await handler(req({ listingId: ID, to: 'xx' }), r); expect(r.code).toBe(400)
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', ''); r = res(); await handler(req(), r); expect(r.code).toBe(503)
  })
  it('볼 수 없는 글(숨김·만료·없음)은 404, AI를 부르지 않음 — 글은 회원 권한으로 읽는다', async () => {
    const s = fake(null); const r = res(); await handler(req(), r); expect(r.code).toBe(404); expect(s.ai).toEqual([]); expect(s.reads[0]).toBe('Bearer tok')
  })
  it('제목·설명을 번역해 저장하고, 같은 글은 다시 부르지 않는다(브라우저가 보낸 글은 쓰지 않음)', async () => {
    const s = fake(); let r = res(); await handler(req({ listingId: ID, to: 'vi', text: '가짜 글' }), r)
    expect(r.code).toBe(200); expect(r.body).toEqual({ title: 'VI:창고 포장', desc: 'VI:월 250만원' }); expect(s.ai).toHaveLength(2)
    expect(s.store.get(`${textHash('창고 포장')}:vi`)?.body).toBe('VI:창고 포장')
    r = res(); await handler(req(), r); expect(r.body.title).toBe('VI:창고 포장'); expect(s.ai).toHaveLength(2) // 두 번째 조회는 AI 0번
  })
  it('같은 글이 번역 중이면 409(busy) — AI를 다시 부르지 않음', async () => {
    const s = fake(); s.store.set(`${textHash('창고 포장')}:vi`, { body: null, cid: 'other' })
    const r = res(); await handler(req(), r); expect(r.code).toBe(409); expect(s.ai).toEqual(['월 250만원'])
  })
})
