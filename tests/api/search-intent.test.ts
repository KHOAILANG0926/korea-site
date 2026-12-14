import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { cleanIntent, cleanSchema, intentHash } from '../../api/search-intent.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const SCHEMA = [{ id: 'job', fields: [{ key: 'wageUnit', options: ['hour', 'day', 'month', 'year'] }] }, { id: 'room', fields: [] }, { id: 'used', fields: [] }]
const Q = '부산에서 월급 받는 공장 일자리 있어?'
const req = (body: Record<string, unknown> = { q: Q, schema: SCHEMA }, headers: Record<string, string> = {}) => ({ method: 'POST', headers: { 'x-real-ip': '1.2.3.4', ...headers }, body })
const AI = JSON.stringify({ kinds: ['job', 'car'], terms: { ko: '공장', vi: 'nhà máy', en: 'factory', fr: 'usine' }, city: ['부산', 'Busan'], attrs: { wageUnit: 'month', visa: 'E9' } })

// 가짜 서버: 저장 표(해시+'intent')·예산·횟수·AI. AI 호출 횟수를 센다.
function fake(opt: { cap?: number; perMin?: number; aiText?: string | null } = {}) {
  const store = new Map<string, { body: string | null; cid: string }>(); let n = 0; const ai: any[] = []; const keys: string[] = []
  const budget = { spent: 0, cap: opt.cap ?? 100_000_000, holds: new Map<string, number>(), fns: [] as string[], usage: [] as string[] }; const hits = new Map<string, number>()
  const f = vi.fn(async (u: string, init?: any) => {
    if (u.includes('/auth/v1/user')) return init?.headers?.Authorization === 'Bearer bad' ? { ok: false, json: async () => null } : { ok: true, json: async () => ({ id: 'u1' }) }
    if (u.includes('api.anthropic.com')) { const b = JSON.parse(init.body); ai.push(b); const t = opt.aiText === undefined ? AI : opt.aiText; return t === null ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => ({ content: [{ type: 'text', text: t }], usage: { input_tokens: 400, output_tokens: 60 } }) } }
    const a = JSON.parse(init.body); const k = `${a.h}:${a.l}`
    if (u.includes('translate_request_hit')) { keys.push(a.rk); const c = (hits.get(a.rk) ?? 0) + 1; hits.set(a.rk, c); return { ok: true, json: async () => c <= (opt.perMin ?? 99) } }
    if (u.includes('record_translation_usage')) { budget.usage.push(a.kind); budget.spent += Math.round(a.cost * 1e6); return { ok: true, json: async () => null } }
    if (u.includes('ai_budget_reserve')) { budget.fns.push(a.f); const okk = budget.spent + a.micro <= budget.cap; const id = `h${budget.holds.size}`; if (okk) { budget.spent += a.micro; budget.holds.set(id, a.micro) }; return { ok: true, json: async () => (okk ? id : null) } }
    if (u.includes('ai_budget_settle')) { if (a.recorded) budget.spent -= budget.holds.get(a.hid) ?? 0; budget.holds.set(a.hid, 0); return { ok: true, json: async () => null } }
    if (u.includes('claim_text_translation')) { const s = store.get(k); if (s?.body) return { ok: true, json: async () => ({ status: 'done', body: s.body }) }; if (s) return { ok: true, json: async () => ({ status: 'busy' }) }; const cid = `c${n++}`; store.set(k, { body: null, cid }); return { ok: true, json: async () => ({ status: 'claimed', claim_id: cid }) } }
    if (u.includes('save_text_translation')) { const s = store.get(k)!; if (s.cid === a.cid && !s.body) s.body = a.b; return { ok: true, json: async () => true } }
    if (u.includes('release_text_translation')) { store.delete(k); return { ok: true, json: async () => null } }
    return { ok: false }
  })
  vi.stubGlobal('fetch', f); return { store, ai, keys, budget }
}

describe('api/search-intent', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('검색어를 조건으로 바꾸고, 선언되지 않은 종류·칸·값·언어는 버린다', async () => {
    const s = fake(); const r = res(); await handler(req(), r)
    expect(r.code).toBe(200)
    expect(r.body.intent).toEqual({ kinds: ['job'], terms: { ko: '공장', vi: 'nhà máy', en: 'factory' }, city: ['부산', 'Busan'], attrs: { wageUnit: 'month' } })
    expect(s.ai).toHaveLength(1); expect(s.ai[0].max_tokens).toBe(800); expect(s.ai[0].messages[0].content).toBe(Q)
    expect(s.budget.fns).toEqual(['search']); expect(s.budget.usage).toEqual(['ai'])
  })
  it('같은 검색어(띄어쓰기·대소문자만 다름)는 저장 결과를 다시 쓴다 — AI 0번', async () => {
    const s = fake(); let r = res(); await handler(req(), r)
    r = res(); await handler(req({ q: `  ${Q.replace(' ', '   ')} `, schema: SCHEMA }), r)
    expect(r.code).toBe(200); expect(r.body.intent.kinds).toEqual(['job']); expect(s.ai).toHaveLength(1); expect(s.budget.usage).toEqual(['ai', 'reused'])
    expect(s.store.get(`${intentHash(Q, cleanSchema(SCHEMA))}:intent`)?.body).toContain('nhà máy')
  })
  it('같은 검색어를 누가 묻는 중이면 409 — AI를 다시 부르지 않음', async () => {
    const s = fake(); s.store.set(`${intentHash(Q, cleanSchema(SCHEMA))}:intent`, { body: null, cid: 'other' })
    const r = res(); await handler(req(), r); expect(r.code).toBe(409); expect(s.ai).toEqual([])
  })
  it('월 공통 예산을 넘으면 503 budget_exhausted — AI를 부르지 않고 신청을 푼다', async () => {
    const s = fake({ cap: 0 }); const r = res(); await handler(req(), r)
    expect(r.code).toBe(503); expect(r.body.error).toBe('budget_exhausted'); expect(s.ai).toEqual([]); expect(s.store.size).toBe(0)
  })
  it('대량 요청은 429 — 검색 전용 열쇠로 따로 센다(원래 IP 저장 안 함)', async () => {
    const s = fake({ perMin: 1 }); let r = res(); await handler(req(), r); expect(r.code).toBe(200)
    r = res(); await handler(req({ q: '다른 검색어 하나 더', schema: SCHEMA }), r); expect(r.code).toBe(429); expect(s.ai).toHaveLength(1)
    expect(s.keys[0]).toMatch(/^s:[0-9a-f]{32}$/); expect(s.keys[0]).not.toContain('1.2.3.4')
  })
  it('AI가 틀린 답(JSON 아님)·실패면 502, 저장하지 않는다(다음 요청이 다시 묻게)', async () => {
    let s = fake({ aiText: '부산 공장입니다' }); let r = res(); await handler(req(), r); expect(r.code).toBe(502); expect(s.store.size).toBe(0)
    s = fake({ aiText: null }); r = res(); await handler(req(), r); expect(r.code).toBe(502); expect(s.budget.usage).toEqual(['ai_failed'])
  })
  it('형식이 틀리면 400, 설정 없으면 503, 틀린 토큰 401 — 비회원은 그대로 쓴다', async () => {
    fake(); let r = res(); await handler(req({ q: '', schema: SCHEMA }), r); expect(r.code).toBe(400)
    r = res(); await handler(req({ q: 'x'.repeat(201), schema: SCHEMA }), r); expect(r.code).toBe(400)
    r = res(); await handler(req({ q: Q, schema: [{ id: 'job"; drop', fields: [] }] }), r); expect(r.code).toBe(400)
    r = res(); await handler(req({ q: Q, schema: [{ id: 'job', fields: [{ key: 'visa' }] }] }), r); expect(r.code).toBe(400) // 자유 글 칸은 받지 않음
    r = res(); await handler(req(undefined, { authorization: 'Bearer bad' }), r); expect(r.code).toBe(401)
    vi.stubEnv('ANTHROPIC_API_KEY', ''); r = res(); await handler(req(), r); expect(r.code).toBe(503)
  })
  it('cleanIntent: 코드 울타리를 벗기고, 종류를 정하면 그 종류의 칸만 남긴다', () => {
    expect(cleanIntent('```json\n{"kinds":["room"],"terms":{"ko":"원룸"},"city":"서울","attrs":{"wageUnit":"month"}}\n```', cleanSchema(SCHEMA))).toEqual({ kinds: ['room'], terms: { ko: '원룸' }, city: ['서울'], attrs: {} })
    expect(cleanIntent('null', cleanSchema(SCHEMA))).toBeNull()
  })
})
