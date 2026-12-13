// api/translate.js 시험: 같은 메시지+언어는 저장 결과 재사용, 번역 중이면 AI 미호출, 회원 열쇠로는 DB 번역 함수를 부르지 않음.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error JS 서버 함수
import handler from '../api/translate.js'

type Call = { url: string; body: unknown; auth: string }
let calls: Call[]; let claim: unknown
const run = async (body: unknown) => {
  const out = { code: 0, body: null as unknown }
  const r = { status: (c: number) => { out.code = c; return r }, json: (j: unknown) => { out.body = j; return r } }
  await handler({ method: 'POST', headers: { authorization: 'Bearer user-token' }, body }, r)
  return out
}
beforeEach(() => {
  calls = []; claim = { status: 'claimed', claim_id: 'cid-1', text: 'DB 본문' }
  process.env.ANTHROPIC_API_KEY = 'ak'; process.env.VITE_SUPABASE_URL = 'https://x.supabase.co'; process.env.VITE_SUPABASE_ANON_KEY = 'anon'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { body?: string; headers?: Record<string, string> }) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body) : null, auth: init?.headers?.Authorization ?? init?.headers?.['x-api-key'] ?? '' })
    if (url.endsWith('/auth/v1/user')) return { ok: true, status: 200, json: async () => ({ id: 'user-1' }) }
    if (url.includes('rpc/claim_translation')) return { ok: true, status: 200, json: async () => claim }
    if (url.includes('rpc/ai_budget_reserve')) return { ok: true, status: 200, json: async () => 'hold-1' } // 월 예산 안
    if (url.includes('rpc/save_translation')) return { ok: true, status: 200, json: async () => true }
    return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'Xin chào' }] }) }
  }))
})
afterEach(() => vi.unstubAllGlobals())
describe('translate api', () => {
  it('번역 대상은 DB 본문이다(브라우저가 보낸 글로 남의 메시지 번역을 만들 수 없음)', async () => {
    await run({ text: '위조한 글', to: 'vi', messageId: 7 })
    const ai = calls.find((c) => c.url.includes('anthropic'))!; expect(JSON.stringify(ai.body)).toContain('DB 본문'); expect(JSON.stringify(ai.body)).not.toContain('위조한 글')
  })
  it('AI가 실패하면 신청을 풀어 바로 다시 시도할 수 있다', async () => {
    const f = fetch as unknown as ReturnType<typeof vi.fn>; const base = f.getMockImplementation()!
    f.mockImplementation(async (url: string, init?: never) => (url.includes('anthropic') ? { ok: false, status: 500, json: async () => ({}) } : base(url, init)))
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 }); expect(o.code).toBe(502)
    expect(calls.find((c) => c.url.includes('release_translation'))!.body).toMatchObject({ m: 7, l: 'vi', cid: 'cid-1' })
    expect(calls.some((c) => c.url.includes('save_translation'))).toBe(false)
  })
  it('새 번역: AI 한 번 → 서버 열쇠로 저장, 회원 uid 전달', async () => {
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 })
    expect(o).toEqual({ code: 200, body: { text: 'Xin chào' } })
    expect(calls.filter((c) => c.url.includes('anthropic')).length).toBe(1)
    const c = calls.find((x) => x.url.includes('claim_translation'))!; expect(c.auth).toBe('Bearer svc'); expect(c.body).toMatchObject({ m: 7, l: 'vi', uid: 'user-1' })
    expect(calls.find((x) => x.url.includes('save_translation'))!.body).toMatchObject({ cid: 'cid-1', b: 'Xin chào' })
    expect(calls.some((x) => x.auth === 'Bearer user-token' && x.url.includes('rpc'))).toBe(false)
  })
  it('저장된 번역이 있으면 AI를 부르지 않는다', async () => {
    claim = { status: 'done', body: '저장됨' }
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 })
    expect(o.body).toEqual({ text: '저장됨', stored: true }); expect(calls.some((c) => c.url.includes('anthropic'))).toBe(false)
  })
  it('번역 중이면 409, AI 호출 없음', async () => {
    claim = { status: 'busy' }
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 })
    expect(o.code).toBe(409); expect(calls.some((c) => c.url.includes('anthropic'))).toBe(false)
  })
  it('AI 호출에 25초 제한시간이 걸린다(DB 신청 유효 120초보다 짧음)', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout'); await run({ text: '안녕', to: 'vi', messageId: 7 }); expect(spy).toHaveBeenCalledWith(25000)
  })
  it('참여자가 아니면(DB가 거절) 403이고 AI를 부르지 않는다', async () => {
    ;(fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (url: string) => (url.endsWith('/auth/v1/user') ? { ok: true, status: 200, json: async () => ({ id: 'u' }) } : { ok: false, status: 400, json: async () => ({}) }))
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 }); expect(o.code).toBe(403)
  })
  it('메시지 번역인데 서버 열쇠가 없으면 저장 없이 번역하지 않는다(503, AI 미호출)', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 })
    expect(o.code).toBe(503); expect(calls.some((c) => c.url.includes('anthropic'))).toBe(false)
  })
  it('메시지 번호 없는 번역(저장 안 되는 번역)은 받지 않는다(400, AI 미호출 — 같은 글 반복 번역 차단)', async () => {
    const o = await run({ text: '안녕', to: 'vi' })
    expect(o.code).toBe(400); expect(calls.some((c) => c.url.includes('anthropic'))).toBe(false)
  })
  it('저장이 거절되면(번역 중 수정·삭제 등) 그 번역을 성공으로 돌려주지 않는다(409 → 다시 신청)', async () => {
    const base = (fetch as unknown as ReturnType<typeof vi.fn>).getMockImplementation()!
    ;(fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async (url: string, init?: unknown) => (String(url).includes('rpc/save_translation') ? { ok: true, status: 200, json: async () => false } : base(url, init)))
    const o = await run({ text: '안녕', to: 'vi', messageId: 7 })
    expect(o.code).toBe(409); expect(o.body).toEqual({ error: 'busy' })
  })
})
