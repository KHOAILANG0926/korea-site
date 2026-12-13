import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { textHash, reserveMicro, usedMicro, requesterKey } from '../../api/listing-translate.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const ID = '11111111-2222-3333-4444-555555555555'
const req = (body: Record<string, unknown> = { listingId: ID, to: 'vi' }, headers: Record<string, string> = { authorization: 'Bearer tok' }) => ({ method: 'POST', headers, body })

// 가짜 서버: 로그인 확인·등록물 읽기(회원 권한)·번역 저장 표(해시+언어)·AI. AI 호출 횟수를 센다.
function fake(row: { title: string; description: string } | null = { title: '창고 포장', description: '월 250만원' }, opt: { cap?: number; perMin?: number; aiFail?: boolean } = {}) {
  const store = new Map<string, { body: string | null; cid: string }>(); let n = 0; const ai: string[] = []; const reads: string[] = []
  const budget = { spent: 0, cap: opt.cap ?? 100_000_000 }; const hits = new Map<string, number>(); const keys: string[] = []
  const f = vi.fn(async (u: string, init?: any) => {
    if (u.includes('/auth/v1/user')) return init?.headers?.Authorization === 'Bearer bad' ? { ok: false, json: async () => null } : { ok: true, json: async () => ({ id: 'u1' }) }
    if (u.includes('/rest/v1/listings')) { reads.push(init?.headers?.Authorization); return { ok: true, json: async () => (row ? [row] : []) } }
    if (u.includes('api.anthropic.com')) { const t = JSON.parse(init.body).messages[0].content; ai.push(t); if (opt.aiFail) return { ok: false, json: async () => ({}) }; return { ok: true, json: async () => ({ content: [{ type: 'text', text: `VI:${t}` }], usage: { input_tokens: 100, output_tokens: 50 } }) } }
    const a = JSON.parse(init.body); const k = `${a.h}:${a.l}`
    if (u.includes('translate_request_hit')) { keys.push(a.rk); const c = (hits.get(a.rk) ?? 0) + 1; hits.set(a.rk, c); return { ok: true, json: async () => c <= (opt.perMin ?? 99) } }
    if (u.includes('ai_budget_reserve')) { const okk = budget.spent + a.micro <= budget.cap; if (okk) budget.spent += a.micro; return { ok: true, json: async () => okk } }
    if (u.includes('ai_budget_settle')) { budget.spent -= Math.max(0, a.reserved - Math.max(0, a.actual)); return { ok: true, json: async () => null } }
    if (u.includes('claim_text_translation')) { const s = store.get(k); if (s?.body) return { ok: true, json: async () => ({ status: 'done', body: s.body }) }; if (s) return { ok: true, json: async () => ({ status: 'busy' }) }; const cid = `c${n++}`; store.set(k, { body: null, cid }); return { ok: true, json: async () => ({ status: 'claimed', claim_id: cid }) } }
    if (u.includes('save_text_translation')) { const s = store.get(k)!; if (s.cid === a.cid && !s.body) s.body = a.b; return { ok: true, json: async () => true } }
    if (u.includes('release_text_translation')) { store.delete(k); return { ok: true, json: async () => null } }
    return { ok: false }
  })
  vi.stubGlobal('fetch', f); return { store, ai, reads, budget, keys }
}

describe('api/listing-translate', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('설정이 없으면 503, 틀린 토큰은 401, 형식이 틀리면 400', async () => {
    fake(); let r = res(); await handler(req({ listingId: ID, to: 'vi' }, { authorization: 'Bearer bad' }), r); expect(r.code).toBe(401)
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
  it('비회원도 번역 — 공개 권한(익명 열쇠)으로 글을 읽고, 요청자는 IP 해시로 센다(원래 IP 저장 안 함)', async () => {
    const s = fake(); const r = res(); await handler(req({ listingId: ID, to: 'vi' }, { 'x-real-ip': '1.2.3.4' }), r)
    expect(r.code).toBe(200); expect(s.reads[0]).toBe('Bearer a'); expect(s.keys[0]).toMatch(/^i:[0-9a-f]{32}$/); expect(s.keys[0]).not.toContain('1.2.3.4')
    expect(requesterKey({ headers: {} }, 'u9', 's')).toBe('u:u9')
  })
  it('대량 요청은 429 — 글을 읽거나 AI를 부르기 전에 막는다', async () => {
    const s = fake(undefined, { perMin: 1 }); let r = res(); await handler(req(), r); expect(r.code).toBe(200)
    r = res(); await handler(req({ listingId: ID, to: 'en' }), r); expect(r.code).toBe(429); expect(s.ai).toHaveLength(2); expect(s.reads).toHaveLength(1)
  })
  it('월 예산(공고·메신저 합계 $100)을 넘으면 AI를 부르지 않고 503 budget_exhausted — 저장된 번역은 계속 나옴', async () => {
    const s = fake(undefined, { cap: reserveMicro('창고 포장') + 10 }); let r = res(); await handler(req(), r)
    expect(r.code).toBe(503); expect(r.body.error).toBe('budget_exhausted'); expect(s.ai).toEqual(['창고 포장']) // 설명 글은 예산이 없어 AI 0번
    expect(s.budget.spent).toBe(usedMicro({ input_tokens: 100, output_tokens: 50 })) // 끝난 호출은 실제 사용량으로 맞춤
    r = res(); await handler(req(), r); expect(s.ai).toHaveLength(1) // 제목 번역은 저장돼 다시 부르지 않음
  })
  it('AI 오류 응답은 비용 0으로 맞추고 신청을 푼다(다음 요청이 다시 시도)', async () => {
    const s = fake(undefined, { aiFail: true }); const r = res(); await handler(req(), r)
    expect(r.code).toBe(502); expect(s.budget.spent).toBe(0); expect(s.store.size).toBe(0)
  })
  it('비용 계산: 잡는 금액은 실제 사용량보다 크다(한도를 넘지 않게)', () => {
    expect(reserveMicro('가'.repeat(1000))).toBeGreaterThan(usedMicro({ input_tokens: 1300, output_tokens: 3000 }) - 1)
    expect(usedMicro({ input_tokens: 1_000_000, output_tokens: 1_000_000 })).toBe(600_000) // Haiku 5.5: $0.10 + $0.50
  })
})
