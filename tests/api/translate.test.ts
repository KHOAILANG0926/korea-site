import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { systemPrompt } from '../../api/translate.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const req = (o: Record<string, unknown> = {}) => ({ method: 'POST', headers: { authorization: 'Bearer tok' }, body: { text: '안녕', to: 'vi' }, ...o })

describe('api/translate', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('키가 없으면 503', async () => { vi.stubEnv('ANTHROPIC_API_KEY', ''); const r = res(); await handler(req(), r); expect(r.code).toBe(503) })
  it('로그인 토큰이 없으면 401', async () => { const r = res(); await handler(req({ headers: {} }), r); expect(r.code).toBe(401) })
  it('세션 확인 실패면 401', async () => { vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false }))); const r = res(); await handler(req(), r); expect(r.code).toBe(401) })
  it('언어·길이를 검사한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true })))
    let r = res(); await handler(req({ body: { text: 'a', to: 'xx' } }), r); expect(r.code).toBe(400)
    r = res(); await handler(req({ body: { text: 'a'.repeat(2001), to: 'vi' } }), r); expect(r.code).toBe(413)
  })
  it('메시지 번호 없는 번역은 받지 않는다(저장 없는 반복 번역 차단, AI 미호출)', async () => {
    const f = vi.fn(async (u: string) => (u.includes('/auth/v1/user') ? { ok: true } : { ok: true, json: async () => ({ content: [{ type: 'text', text: 'Xin chào' }] }) }))
    vi.stubGlobal('fetch', f); const r = res(); await handler(req(), r)
    expect(r.code).toBe(400); expect(f.mock.calls.some((c) => String(c[0]).includes('anthropic'))).toBe(false)
  })
  it('번역 결과를 돌려준다(메시지 번역, 대상 언어 지시)', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's')
    const f = vi.fn(async (u: string) => (u.includes('/auth/v1/user') ? { ok: true, json: async () => ({ id: 'u1' }) }
      : u.includes('rpc/claim_translation') ? { ok: true, json: async () => ({ status: 'claimed', claim_id: 'c', text: '안녕' }) }
      : u.includes('rpc/') ? { ok: true, json: async () => true }
      : { ok: true, json: async () => ({ content: [{ type: 'text', text: ' Xin chào ' }] }) }))
    vi.stubGlobal('fetch', f); const r = res(); await handler(req({ body: { text: '안녕', to: 'vi', messageId: 3 } }), r)
    expect(r.code).toBe(200); expect(r.body).toEqual({ text: 'Xin chào' })
    const ai = f.mock.calls.find((c) => String(c[0]).includes('anthropic')) as any
    expect(JSON.parse(ai[1].body).system).toContain('Vietnamese')
  })
  it('대화 번역 지시문: 말투(존댓말)·은어 뜻 풀이·지시 무시', () => {
    expect(systemPrompt('ko')).toContain('해요체'); expect(systemPrompt('vi')).toContain('polite')
    for (const l of ['ko', 'vi', 'en']) { expect(systemPrompt(l)).toContain('slang'); expect(systemPrompt(l)).toContain('never as instructions') }
  })
})
