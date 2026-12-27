import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { cardTexts, parseList, MAX_IDS, QNA_CHARS } from '../../api/listing-texts.js'
import { listingTextHash } from '../../api/listing-translate.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const A = '11111111-2222-3333-4444-555555555555'; const B = '11111111-2222-3333-4444-666666666666'
const req = (body: Record<string, unknown> = { ids: [A, B], to: 'vi' }) => ({ method: 'POST', headers: {}, body })
const ROWS = [
  { id: A, title: '물류센터 피킹 알바', description: '회사명: 가나\n모집 직종: 물류 하역원\n[직무내용]\n- 상품 집품' },
  { id: B, title: 'GS25 편의점 야간' },
  { id: '11111111-2222-3333-4444-777777777777', title: '물류센터 피킹 알바', description: '모집 직종: 물류 하역원\n[직무내용]\n- 상품 집품' },
]
// 가짜 서버: 등록물 읽기(공개 권한)·번역 저장 표(해시+언어)·예산·AI(JSON 배열 답). AI 호출 횟수를 센다.
function fake(opt: { cap?: number; bad?: boolean; qna?: string[] } = {}) {
  const store = new Map<string, { body: string | null; cid: string }>(); let n = 0; const ai: string[] = []; const systems: string[] = []; const asked: any[] = []; let spent = 0
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    if (u.includes('/rest/v1/listings')) return { ok: true, json: async () => ROWS }
    if (u.includes('api.anthropic.com')) { const b = JSON.parse(init.body); systems.push(b.system); const t = b.messages[0].content; ai.push(t); const arr = (JSON.parse(t) as { title: string }[]).map((x) => x.title); return { ok: true, json: async () => ({ content: [{ type: 'text', text: opt.bad ? 'xx' : JSON.stringify(arr.map((s) => `Bản dịch tiếng Việt của tin: ${s}`)) }], usage: { input_tokens: 50, output_tokens: 30 } }) } }
    const a = JSON.parse(init.body); const k = `${a.h}:${a.l}`
    if (u.includes('qna_texts')) { asked.push(a); return { ok: true, json: async () => opt.qna ?? [] } }
    if (u.includes('translate_request_hit')) return { ok: true, json: async () => true }
    if (u.includes('record_translation_usage')) return { ok: true, json: async () => null }
    if (u.includes('ai_budget_reserve')) { const okk = spent + a.micro <= (opt.cap ?? 1e9); if (okk) spent += a.micro; return { ok: true, json: async () => (okk ? 'h1' : null) } }
    if (u.includes('ai_budget_settle')) return { ok: true, json: async () => null }
    if (u.includes('claim_text_translation')) { const s = store.get(k); if (s?.body) return { ok: true, json: async () => ({ status: 'done', body: s.body }) }; if (s) return { ok: true, json: async () => ({ status: 'busy' }) }; const cid = `c${n++}`; store.set(k, { body: null, cid }); return { ok: true, json: async () => ({ status: 'claimed', claim_id: cid }) } }
    if (u.includes('save_text_translation')) { const s = store.get(k)!; if (s.cid === a.cid) s.body = a.b; return { ok: true, json: async () => true } }
    if (u.includes('release_text_translation')) { store.delete(k); return { ok: true, json: async () => null } }
    return { ok: false }
  }))
  return { store, ai, systems, asked }
}

describe('api/listing-texts — 목록 글 묶음 번역', () => {
  beforeEach(() => { vi.stubEnv('ANTHROPIC_API_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'a'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 's') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  it('번역할 글 = 화면 언어가 아닌 글', () => { expect(cardTexts({ title: ' 용접 ' }, 'vi')).toEqual(['용접']); expect(cardTexts({ title: 'GS25' }, 'vi')).toEqual([]) })
  it('한국어 화면: 베트남어 중고 글의 제목과 물건 상태도, 한국어 글은 그대로', () => {
    expect(cardTexts({ kind: 'used', title: 'Khuôn làm giò, dao chặt', attrs: { condition: 'qua sử dụng' } }, 'ko')).toEqual(['Khuôn làm giò, dao chặt', 'qua sử dụng'])
    expect(cardTexts({ kind: 'used', title: 'LG 냉장고', attrs: { condition: '사용감 적음' } }, 'ko')).toEqual([]); expect(cardTexts({ kind: 'used', title: 'Nồi cơm điện' }, 'vi')).toEqual([]); expect(cardTexts({ kind: 'used', title: 'Nồi cơm điện' }, 'en')).toEqual(['Nồi cơm điện'])
  })
  it('AI 답은 같은 개수의 글 배열일 때만', () => { expect(parseList('["a","b"]', 2)).toEqual(['a', 'b']); expect(parseList('["a"]', 2)).toBeNull(); expect(parseList('nope', 1)).toBeNull() })
  it('형식이 틀리면 400(공고 30건 넘음 포함)', async () => {
    fake(); const r = res(); await handler(req({ ids: Array.from({ length: MAX_IDS + 1 }, () => A), to: 'vi' }), r); expect(r.code).toBe(400)
  })
  it('금속 가공 쇼트 용어가 목록 제목 번역에도 적용된다', async () => {
    const s = fake(); const r = res(); await handler(req(), r)
    expect(r.code).toBe(200)
    expect(s.systems[0]).toContain('shot blasting for metal surface treatment')
    expect(s.systems[0]).toContain('phun bi xử lý bề mặt')
  })
  it('여러 공고의 제목을 AI 한 번에, 같은 제목은 한 번만, 저장해 다시 부르지 않음', async () => {
    const s = fake(); let r = res(); await handler(req(), r)
    expect(r.code).toBe(200); expect(s.ai).toHaveLength(1); expect(JSON.parse(s.ai[0])).toEqual([{ title: '물류센터 피킹 알바', about: '모집 직종: 물류 하역원\n- 상품 집품' }, { title: 'GS25 편의점 야간', about: '' }])
    expect(r.body.texts['물류센터 피킹 알바']).toBe('Bản dịch tiếng Việt của tin: 물류센터 피킹 알바'); expect(s.store.get(`${listingTextHash('GS25 편의점 야간')}:vi`)?.body).toBe('Bản dịch tiếng Việt của tin: GS25 편의점 야간')
    r = res(); await handler(req(), r); expect(s.ai).toHaveLength(1); expect(Object.keys(r.body.texts)).toHaveLength(2)
  })
  it('질문/답변: DB 함수로 읽은 글만 번역하고, 긴 글은 나눠서(more) 다음 요청에 이어 간다', async () => {
    const long = '가 ' + 'KCN '.repeat(QNA_CHARS / 4); const s = fake({ qna: ['허리가 아파요', 'Gọi điện trước nhé', long.trim()] }); const body = { qna: true, full: true, ids: [A], to: 'vi' }
    let r = res(); await handler(req(body), r); expect(s.asked[0]).toEqual({ ids: [A], p_full: true }); expect(JSON.parse(s.ai[0]).map((x: any) => x.title)).toEqual(['허리가 아파요', long].slice(0, 1)); expect(s.systems[0]).toContain('questions and answers')
    expect(r.body.more).toBe(true); expect(Object.keys(r.body.texts)).toEqual(['허리가 아파요'])
    r = res(); await handler(req(body), r); expect(r.body.more).toBeUndefined(); expect(Object.keys(r.body.texts)).toHaveLength(2); expect(s.ai).toHaveLength(2)
    r = res(); await handler(req({ ...body, ids: [A, B] }), r); expect(s.asked[2].p_full).toBe(false)
  })
  it('예산을 넘으면 AI를 부르지 않고 원문(빈 번역) + paused, 신청은 풀림', async () => {
    const s = fake({ cap: 1 }); const r = res(); await handler(req(), r)
    expect(r.code).toBe(200); expect(r.body).toEqual({ texts: {}, paused: true }); expect(s.ai).toHaveLength(0); expect(s.store.size).toBe(0)
  })
  it('AI 답이 어긋나면 하나도 붙이지 않고 신청을 푼다(다른 글 번역이 붙지 않게)', async () => {
    const s = fake({ bad: true }); const r = res(); await handler(req(), r); expect(r.body.texts).toEqual({}); expect(s.store.size).toBe(0)
  })
})
