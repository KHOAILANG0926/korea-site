import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { amounts, cleanAnswer, cleanHistory, inventedAmounts, roomFacts } from '../../api/room-ask.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const ID = '00000000-0000-4000-8000-000000000001'
const ROOM = { kind: 'room', title: 'Phòng one-room – 도마동', description: 'Cọc 1tr nhà 330k\nLiên hệ 010-0000-0000 <b>', price: '월세 100/33', city: '대전', address: '도마동', attrs: { deal: 'monthly', deposit: 100, rent: 33, roomType: 'one', near: '도마역', fb: '100012345678901' } }
const req = (body: Record<string, unknown> = {}, headers: Record<string, string> = {}) => ({ method: 'POST', headers: { 'x-real-ip': '1.2.3.4', ...headers }, body: { listingId: ID, q: 'Phòng này cọc bao nhiêu?', lang: 'vi', ...body } })
const say = (answer: string, message = '') => JSON.stringify({ answer, message })

function fake(opt: { cap?: number; perMin?: number; ai?: string | null; row?: unknown } = {}) {
  const ai: any[] = []; const keys: string[] = []; const calls: string[] = []; const read: any[] = []; let hits = 0
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    if (u.includes('/auth/v1/user')) return init.headers.Authorization === 'Bearer bad' ? { ok: false } : { ok: true, json: async () => ({ id: 'u1' }) }
    if (u.includes('api.anthropic.com')) { ai.push(JSON.parse(init.body)); return opt.ai === null ? { ok: false } : { ok: true, json: async () => ({ content: [{ type: 'text', text: opt.ai ?? say('Cọc 1.000.000 won, mỗi tháng 330.000 won.') }], usage: { input_tokens: 100, output_tokens: 20 } }) } }
    if (u.includes('/rest/v1/listings')) { read.push([u, init.headers.Authorization]); return { ok: true, json: async () => (opt.row === null ? [] : [opt.row ?? ROOM]) } }
    const a = JSON.parse(init.body); calls.push(u.split('/rpc/')[1] + (a.kind ? `:${a.kind}` : '') + (a.recorded !== undefined ? `:${a.recorded}` : ''))
    if (u.includes('translate_request_hit')) { keys.push(a.rk); return { ok: true, json: async () => ++hits <= (opt.perMin ?? 99) } }
    if (u.includes('ai_budget_reserve')) return { ok: true, json: async () => (a.micro <= (opt.cap ?? 1e8) ? 'h1' : null) }
    return { ok: true, json: async () => null }
  }))
  return { ai, keys, calls, read }
}

describe('api/room-ask', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's'); vi.spyOn(console, 'warn').mockImplementation(() => undefined) })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('글에 적힌 내용으로 답한다 — 방 글은 서버가 요청자 권한으로 읽고, 금액은 전체 금액으로 준다', async () => {
    const s = fake(); const r = res(); await handler(req({ room: { rent: 1 } }), r)
    expect(r.code).toBe(200); expect(r.body).toEqual({ answer: 'Cọc 1.000.000 won, mỗi tháng 330.000 won.', message: '' })
    const p = s.ai[0].messages[0].content; expect(p).toContain('Monthly rent: 330,000 won'); expect(p).toContain('Deposit: 1,000,000 won'); expect(p).toContain('only the nearby station'); expect(p).not.toContain('100012345678901'); expect(p).not.toContain('<b>')
    expect(s.read[0][1]).toBe('Bearer a'); expect(s.calls).toEqual(['translate_request_hit', 'ai_budget_reserve', 'record_translation_usage:ai', 'ai_budget_settle:true'])
    expect(s.keys[0]).toMatch(/^q:[0-9a-f]{32}$/)
  })
  it('글에 없으면 없다고 하고 보낼 문장을 준다', async () => {
    fake({ row: { ...ROOM, description: 'Nhượng phòng', price: '', attrs: {} }, ai: say('Bài đăng không ghi giá.', 'Phòng còn không? Cọc và tiền tháng bao nhiêu?') }); const r = res(); await handler(req(), r)
    expect(r.body.message).toContain('Cọc'); expect(roomFacts({ attrs: {} })).toContain('Monthly rent: not stated in the post')
  })
  it('글에 없는 금액을 지어낸 답은 내보내지 않는다', async () => {
    for (const bad of ['Giá 450.000 won.', '월세는 45만원입니다', 'Khoảng 5 triệu', 'Cọc 3tr']) { fake({ ai: say(bad) }); const r = res(); await handler(req(), r); expect([bad, r.code]).toEqual([bad, 502]) }
    fake({ ai: say('Bài không ghi 500k.') }); const r = res(); await handler(req({ q: 'Giảm còn 500k được không?' }), r); expect(r.code).toBe(200) // 질문에 나온 금액
  })
  it('금액 읽기: 단위·줄임말', () => {
    expect(amounts('33만원 · 330.000 won · 1,5 triệu · 420k · tầng 4').map((x) => x.won)).toEqual([330000, 330000, 1500000, 420000, 4])
    expect(inventedAmounts('Cọc 1.300.000 won, 650.000 won/tháng', 'cọc 1tr300 tháng 650')).toEqual([]); expect(inventedAmounts('2.000.000 won, 380.000 won', '200/38')).toEqual([])
    expect(inventedAmounts('1.500.000 won', 'coc 1tr5')).toEqual([]); expect(inventedAmounts('Tầng 4, đi bộ 5 phút', '')).toEqual([]); expect(inventedAmounts('900.000 won', '200/38')).toEqual([900000])
  })
  it('칸은 비었지만 글에 줄여 적은 가격이 있으면 그 금액으로 답할 수 있다(운영 확인 2026-12-28)', async () => {
    const row = { ...ROOM, description: 'Cọc 3tr-650k\nCọc 5tr-600k', price: '', attrs: {} }
    const s = fake({ row, ai: say('Có hai lựa chọn: cọc 3.000.000 won, tháng 650.000 won; hoặc cọc 5.000.000 won, tháng 600.000 won.') }); let r = res(); await handler(req(), r)
    expect(r.code).toBe(200); expect(s.ai[0].system).toContain('Cọc 3tr-650k')
    fake({ row, ai: say('Cọc 4.000.000 won.') }); r = res(); await handler(req(), r); expect(r.code).toBe(502)
  })
  it('100/33 표기 설명은 다른 방에서도 막지 않는다', () => expect(inventedAmounts('100/33 = 1.000.000 won, 330.000 won', '70/22 100/33 nghĩa là gì?')).toEqual([]))
  it('보증금 0과 모름을 구분하고, 전세는 월세 없음으로', () => {
    expect(roomFacts({ attrs: { rent: 35, deposit: 0 } })).toContain('Deposit: no deposit'); expect(roomFacts({ attrs: { rent: 35 } })).toContain('Deposit: not stated')
    expect(roomFacts({ attrs: { deal: 'jeonse', deposit: 4000 } })).toMatch(/Monthly rent: none.*\nJeonse deposit: 40,000,000 won/)
  })
  it('숨긴 글·방이 아닌 글은 404 — AI를 부르지 않음', async () => {
    for (const row of [null, { ...ROOM, kind: 'used' }]) { const s = fake({ row }); const r = res(); await handler(req(), r); expect(r.code).toBe(404); expect(s.ai).toEqual([]) }
  })
  it('대량 요청 429, 예산 초과 503 — AI를 부르지 않음. AI 실패는 502', async () => {
    let s = fake({ perMin: 0 }); let r = res(); await handler(req(), r); expect(r.code).toBe(429); expect(s.ai).toEqual([])
    s = fake({ cap: 0 }); r = res(); await handler(req(), r); expect([r.code, r.body.error]).toEqual([503, 'budget_exhausted']); expect(s.ai).toEqual([])
    s = fake({ ai: null }); r = res(); await handler(req(), r); expect(r.code).toBe(502); expect(s.calls).toContain('ai_budget_settle:false')
    fake({ ai: '그냥 글' }); r = res(); await handler(req(), r); expect(r.code).toBe(502)
  })
  it('형식이 틀리면 400, 틀린 토큰 401, 설정 없으면 503', async () => {
    fake()
    for (const b of [{ q: '' }, { q: 'x'.repeat(301) }, { lang: 'fr' }, { lang: 'toString' }, { listingId: "1' or 1" }]) { const r = res(); await handler(req(b), r); expect(r.code).toBe(400) }
    let r = res(); await handler(req({}, { authorization: 'Bearer bad' }), r); expect(r.code).toBe(401)
    r = res(); await handler({ method: 'GET', headers: {} }, r); expect(r.code).toBe(405)
    vi.stubEnv('ANTHROPIC_API_KEY', ''); r = res(); await handler(req(), r); expect(r.code).toBe(503)
  })
  it('앞서 주고받은 말은 최근 3개만, 답 모양 검사', () => {
    expect(cleanHistory([1, 2, 3, 4].map((n) => ({ q: `q${n}`, a: 'a' })))).toHaveLength(3); expect(cleanHistory('x')).toEqual([]); expect(cleanHistory([{ q: 'a' }])).toEqual([])
    expect(cleanAnswer('```json\n{"answer":"ok"}\n```')).toEqual({ answer: 'ok', message: '' }); expect(cleanAnswer('{"answer":""}')).toBeNull(); expect(cleanAnswer('null')).toBeNull()
  })
})
