import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { LISTING_MODEL, jobHint, listingTextHash, textHash, reserveMicro, requesterKey } from '../../api/listing-translate.js'
import { costUsd, untranslated } from '../../api/_lib/translateAi.js'

const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const ID = '11111111-2222-3333-4444-555555555555'
const req = (body: Record<string, unknown> = { listingId: ID, to: 'vi' }, headers: Record<string, string> = { authorization: 'Bearer tok' }) => ({ method: 'POST', headers, body })

// 가짜 서버: 로그인 확인·등록물 읽기(회원 권한)·번역 저장 표(해시+언어)·AI. AI 호출 횟수를 센다.
function fake(row: { title: string; description: string } | null = { title: '창고 포장', description: '월 250만원' }, opt: { cap?: number; perMin?: number; aiFail?: boolean; echo?: number } = {}) {
  const store = new Map<string, { body: string | null; cid: string }>(); let n = 0; const ai: string[] = []; const systems: string[] = []; const prompts: string[] = []; const reads: string[] = []
  const budget = { spent: 0, cap: opt.cap ?? 100_000_000, holds: new Map<string, number>(), usage: [] as string[] }; const hits = new Map<string, number>(); const keys: string[] = []
  const f = vi.fn(async (u: string, init?: any) => {
    if (u.includes('/auth/v1/user')) return init?.headers?.Authorization === 'Bearer bad' ? { ok: false, json: async () => null } : { ok: true, json: async () => ({ id: 'u1' }) }
    if (u.includes('/rest/v1/listings')) { reads.push(init?.headers?.Authorization); return { ok: true, json: async () => (row ? [row] : []) } }
    if (u.includes('api.anthropic.com')) { const b = JSON.parse(init.body); systems.push(b.system); prompts.push(b.messages[0].content); const t = /<translate>\n([\s\S]*)\n<\/translate>$/.exec(b.messages[0].content)![1]; ai.push(t); if (ai.length <= (opt.echo ?? 0)) return { ok: true, json: async () => ({ content: [{ type: 'text', text: t }], usage: { input_tokens: 100, output_tokens: 50 } }) }; if (opt.aiFail) return { ok: false, json: async () => ({}) }; return { ok: true, json: async () => ({ content: [{ type: 'text', text: `Bản dịch tiếng Việt của tin: ${t}` }], usage: { input_tokens: 100, output_tokens: 50 } }) } }
    const a = JSON.parse(init.body); const k = `${a.h}:${a.l}`
    if (u.includes('translate_request_hit')) { keys.push(a.rk); const c = (hits.get(a.rk) ?? 0) + 1; hits.set(a.rk, c); return { ok: true, json: async () => c <= (opt.perMin ?? 99) } }
    // 예산: 이번 달 사용액 = 기록된 비용 + 잡아 둔 금액(DB와 같은 규칙)
    if (u.includes('record_translation_usage')) { budget.usage.push(a.kind); budget.spent += Math.round(a.cost * 1e6); return { ok: true, json: async () => null } }
    if (u.includes('ai_budget_reserve')) { const okk = budget.spent + a.micro <= budget.cap; const id = `h${budget.holds.size}`; if (okk) { budget.spent += a.micro; budget.holds.set(id, a.micro) }; return { ok: true, json: async () => (okk ? id : null) } }
    if (u.includes('ai_budget_settle')) { if (a.recorded) budget.spent -= budget.holds.get(a.hid) ?? 0; budget.holds.set(a.hid, 0); return { ok: true, json: async () => null } }
    if (u.includes('claim_text_translation')) { const s = store.get(k); if (s?.body) return { ok: true, json: async () => ({ status: 'done', body: s.body }) }; if (s) return { ok: true, json: async () => ({ status: 'busy' }) }; const cid = `c${n++}`; store.set(k, { body: null, cid }); return { ok: true, json: async () => ({ status: 'claimed', claim_id: cid }) } }
    if (u.includes('save_text_translation')) { const s = store.get(k)!; if (s.cid === a.cid && !s.body) s.body = a.b; return { ok: true, json: async () => true } }
    if (u.includes('release_text_translation')) { store.delete(k); return { ok: true, json: async () => null } }
    return { ok: false }
  })
  vi.stubGlobal('fetch', f); return { store, ai, systems, prompts, reads, budget, keys }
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
    expect(r.code).toBe(200); expect(r.body).toEqual({ title: 'Bản dịch tiếng Việt của tin: 창고 포장', desc: 'Bản dịch tiếng Việt của tin: 월 250만원' }); expect(s.ai).toHaveLength(2)
    expect(s.store.get(`${listingTextHash('창고 포장')}:vi`)?.body).toBe('Bản dịch tiếng Việt của tin: 창고 포장')
    r = res(); await handler(req(), r); expect(r.body.title).toBe('Bản dịch tiếng Việt của tin: 창고 포장'); expect(s.ai).toHaveLength(2) // 두 번째 조회는 AI 0번
  })
  it('예전 방식으로 저장된 번역은 쓰지 않고 새 칸에 한 번만 다시 번역한다', async () => {
    const s = fake({ title: '', description: '금속 쇼트 작업' }); s.store.set(`${textHash('금속 쇼트 작업')}:vi`, { body: 'Làm ca ngắn', cid: 'old' })
    for (let i = 0; i < 2; i++) { const r = res(); await handler(req(), r); expect(r.body.desc).toBe('Bản dịch tiếng Việt của tin: 금속 쇼트 작업') }
    expect(s.ai).toHaveLength(1); expect(s.store.get(`${textHash('금속 쇼트 작업')}:vi`)?.body).toBe('Làm ca ngắn')
  })
  it('제목은 공고의 직종·직무내용을 참고로 붙여 번역한다(참고 글은 번역 대상이 아님)', async () => {
    const s = fake({ title: '생산직 (쇼트)', description: '회사명: 가나\n모집 직종: 금속 표면처리원\n[직무내용]\n- 쇼트 작업자' }); await handler(req(), res())
    expect(s.prompts.find((p) => p.includes('<about>'))).toBe('<about>\n모집 직종: 금속 표면처리원\n- 쇼트 작업자\n</about>\n<translate>\n생산직 (쇼트)\n</translate>')
    expect(jobHint('직종 줄이 없는 글\n포장 업무')).toBe('직종 줄이 없는 글\n포장 업무')
  })
  it('베트남어 금속 가공 공고에서 쇼트는 표면 처리 용어로 안내한다', async () => {
    const s = fake({ title: '금속 쇼트 작업', description: '' }); const r = res(); await handler(req(), r)
    expect(r.code).toBe(200)
    expect(s.systems[0]).toContain('shot blasting for metal surface treatment')
    expect(s.systems[0]).toContain('phun bi xử lý bề mặt')
    expect(s.systems[0]).toContain('not as a short shift')
  })
  it('번역하지 않고 한국어를 돌려준 답은 저장하지 않고 한 번 더 부른다(대표 2026-12-24)', async () => {
    const row = { title: '', description: '당사는 볼트 생산 업체입니다' }; let s = fake(row, { echo: 1 }); let r = res(); await handler(req(), r)
    expect(r.code).toBe(200); expect(r.body.desc).toBe(`Bản dịch tiếng Việt của tin: ${row.description}`); expect(s.ai).toHaveLength(2)
    s = fake(row, { echo: 9 }); r = res(); await handler(req(), r); expect(r.code).toBe(502); expect(s.ai).toHaveLength(2); expect(s.store.size).toBe(0)
  })
  it('이미 한국어로 저장된 번역은 쓰지 않고 다시 번역해 저장한다(다음부터 AI 0번)', async () => {
    const d = '당사는 볼트 생산 업체입니다'; const s = fake({ title: '', description: d }); s.store.set(`${listingTextHash(d)}:vi`, { body: d, cid: 'old' })
    for (let i = 0; i < 2; i++) { const r = res(); await handler(req(), r); expect(r.body.desc).toBe(`Bản dịch tiếng Việt của tin: ${d}`) }
    expect(s.ai).toHaveLength(1); expect(s.store.get(`${listingTextHash(d)}:vi`)?.body).toBe(d)
  })
  it('회사 이름·주소만 한글인 번역은 정상', () => {
    expect(untranslated('x', 'Tên công ty: 주식회사합동화스너\nNơi làm việc: 경기도 남양주시 진접읍 48\nCông ty chuyên sản xuất và bán bu lông, ốc vít các loại', 'vi')).toBe(false)
    expect(untranslated('x', '당사는 볼트 생산 업체입니다 (VMC)', 'vi')).toBe(true)
  })
  it('같은 글이 번역 중이면 409(busy) — AI를 다시 부르지 않음', async () => {
    const s = fake(); s.store.set(`${listingTextHash('창고 포장')}:vi`, { body: null, cid: 'other' })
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
    const s = fake(undefined, { cap: 43_000 } /* 한 번 부를 금액만 되는 예산 */); let r = res(); await handler(req(), r)
    expect(r.code).toBe(503); expect(r.body.error).toBe('budget_exhausted'); expect(s.ai).toEqual(['창고 포장']) // 설명 글은 예산이 없어 AI 0번
    expect(s.budget.spent).toBe(Math.round(costUsd(LISTING_MODEL, 100, 50) * 1e6)) // 끝난 호출은 실제 사용량(기존 집계에 기록)으로 맞춤
    r = res(); await handler(req(), r); expect(s.ai).toHaveLength(1) // 제목 번역은 저장돼 다시 부르지 않음
  })
  it('AI 실패는 신청을 풀고(다음 요청이 다시 시도) 실패로 기록, 비용이 났는지 모르므로 잡은 금액은 그대로 셈', async () => {
    const s = fake(undefined, { aiFail: true }); const r = res(); await handler(req(), r)
    expect(r.code).toBe(502); expect(s.store.size).toBe(0); expect(s.budget.usage).toEqual(['ai_failed', 'ai_failed'])
    expect(s.budget.spent).toBeGreaterThanOrEqual(reserveMicro('창고 포장') + reserveMicro('월 250만원'))
  })
  it('저장된 번역을 돌려줄 때는 재사용으로 기록(기존 집계의 재사용률)', async () => {
    const s = fake(); await handler(req(), res()); await handler(req(), res())
    expect(s.budget.usage).toEqual(['ai', 'ai', 'reused', 'reused'])
  })
  it('비용 계산: 잡는 금액은 최대 사용량 이상, 가격을 모르는 모델은 비싼 값으로', () => {
    expect(reserveMicro('가'.repeat(1000))).toBeGreaterThanOrEqual(Math.round(costUsd(LISTING_MODEL, 1300, 4000) * 1e6))
    expect(reserveMicro('가'.repeat(1000), 'unknown-model')).toBe(Math.ceil(1300 * 5 + 4000 * 25))
  })
})
