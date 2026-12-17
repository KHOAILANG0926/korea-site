import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { cardTexts, parseList, MAX_IDS } from '../../api/listing-texts.js'
import { textHash } from '../../api/listing-translate.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const A = '11111111-2222-3333-4444-555555555555'; const B = '11111111-2222-3333-4444-666666666666'
const req = (body: Record<string, unknown> = { ids: [A, B], to: 'vi' }) => ({ method: 'POST', headers: {}, body })
const ROWS = [
  { id: A, title: '물류센터 피킹 알바', city: '경기 이천시', description: '근무형태: 월~토 근무' },
  { id: B, title: 'GS25 편의점 야간', city: '경기 이천시', description: '근무형태: 주 3일' },
]
// 가짜 서버: 등록물 읽기(공개 권한)·번역 저장 표(해시+언어)·예산·AI(JSON 배열 답). AI 호출 횟수를 센다.
function fake(opt: { cap?: number; bad?: boolean } = {}) {
  const store = new Map<string, { body: string | null; cid: string }>(); let n = 0; const ai: string[] = []; let spent = 0
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    if (u.includes('/rest/v1/listings')) return { ok: true, json: async () => ROWS }
    if (u.includes('api.anthropic.com')) { const t = JSON.parse(init.body).messages[0].content; ai.push(t); const arr = JSON.parse(t) as string[]; return { ok: true, json: async () => ({ content: [{ type: 'text', text: opt.bad ? 'xx' : JSON.stringify(arr.map((s) => `VI:${s}`)) }], usage: { input_tokens: 50, output_tokens: 30 } }) } }
    const a = JSON.parse(init.body); const k = `${a.h}:${a.l}`
    if (u.includes('translate_request_hit')) return { ok: true, json: async () => true }
    if (u.includes('record_translation_usage')) return { ok: true, json: async () => null }
    if (u.includes('ai_budget_reserve')) { const okk = spent + a.micro <= (opt.cap ?? 1e9); if (okk) spent += a.micro; return { ok: true, json: async () => (okk ? 'h1' : null) } }
    if (u.includes('ai_budget_settle')) return { ok: true, json: async () => null }
    if (u.includes('claim_text_translation')) { const s = store.get(k); if (s?.body) return { ok: true, json: async () => ({ status: 'done', body: s.body }) }; if (s) return { ok: true, json: async () => ({ status: 'busy' }) }; const cid = `c${n++}`; store.set(k, { body: null, cid }); return { ok: true, json: async () => ({ status: 'claimed', claim_id: cid }) } }
    if (u.includes('save_text_translation')) { const s = store.get(k)!; if (s.cid === a.cid) s.body = a.b; return { ok: true, json: async () => true } }
    if (u.includes('release_text_translation')) { store.delete(k); return { ok: true, json: async () => null } }
    return { ok: false }
  }))
  return { store, ai }
}

describe('api/listing-texts — 목록 글 묶음 번역', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  it('카드 글 = 제목·지역·근무요일(끝의 근무 뺌), 한글 있는 것만', () => expect(cardTexts({ title: 'GS25', city: '경기 이천시', description: '근무형태: 월~토 근무' })).toEqual(['경기 이천시', '월~토']))
  it('AI 답은 같은 개수의 글 배열일 때만', () => { expect(parseList('["a","b"]', 2)).toEqual(['a', 'b']); expect(parseList('["a"]', 2)).toBeNull(); expect(parseList('nope', 1)).toBeNull() })
  it('형식이 틀리면 400(공고 30건 넘음 포함)', async () => {
    fake(); const r = res(); await handler(req({ ids: Array.from({ length: MAX_IDS + 1 }, () => A), to: 'vi' }), r); expect(r.code).toBe(400)
  })
  it('여러 공고의 글을 AI 한 번에, 같은 지역은 한 번만, 저장해 다시 부르지 않음', async () => {
    const s = fake(); let r = res(); await handler(req(), r)
    expect(r.code).toBe(200); expect(s.ai).toHaveLength(1); expect(JSON.parse(s.ai[0])).toEqual(['물류센터 피킹 알바', '경기 이천시', '월~토', 'GS25 편의점 야간', '주 3일'])
    expect(r.body.texts['경기 이천시']).toBe('VI:경기 이천시'); expect(s.store.get(`${textHash('주 3일')}:vi`)?.body).toBe('VI:주 3일')
    r = res(); await handler(req(), r); expect(s.ai).toHaveLength(1); expect(Object.keys(r.body.texts)).toHaveLength(5)
  })
  it('예산을 넘으면 AI를 부르지 않고 원문(빈 번역) + paused, 신청은 풀림', async () => {
    const s = fake({ cap: 1 }); const r = res(); await handler(req(), r)
    expect(r.code).toBe(200); expect(r.body).toEqual({ texts: {}, paused: true }); expect(s.ai).toHaveLength(0); expect(s.store.size).toBe(0)
  })
  it('AI 답이 어긋나면 하나도 붙이지 않고 신청을 푼다(다른 글 번역이 붙지 않게)', async () => {
    const s = fake({ bad: true }); const r = res(); await handler(req(), r); expect(r.body.texts).toEqual({}); expect(s.store.size).toBe(0)
  })
})
