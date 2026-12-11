import { afterEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/ingest.js'

// 실제 서버 대신 가짜 DB(fetch)로 입구 전체(열쇠 확인 → 변환 → 중복 조회 → 숨김 등록)를 한 번 통과시킨다.
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const req = (items: unknown[], token = 't0k') => ({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body: { items } })
const item = { source: 'facebook', source_id: 'p1', text: '인천 남동공단 포장 직원 모집 010-1234-5678', company: '가나다산업', region: '인천' }

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('POST /api/ingest 전체 흐름', () => {
  it('열쇠가 맞으면 숨김으로 한 건 등록하고, 같은 글을 다시 보내면 등록하지 않는다', async () => {
    vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'owner-1'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    const stored: any[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (init?.method === 'POST') { stored.push(...JSON.parse(init.body)); return { ok: true } }
      const field = /attrs-%3E%3E(\w+)=in/.exec(url)![1]
      return { ok: true, json: async () => stored.filter((r) => (url as string).includes(r.attrs[field])).map((r) => ({ attrs: r.attrs })) }
    }))
    const a = res(); await handler(req([item]) as any, a as any)
    expect(a.code).toBe(200); expect(a.body.inserted).toBe(1)
    expect(stored[0].hidden).toBe(true); expect(stored[0].owner_id).toBe('owner-1'); expect(stored[0].attrs.extracted.company).toBe('가나다산업')
    const b = res(); await handler(req([item]) as any, b as any)
    expect(b.body.inserted).toBe(0); expect(b.body.skipped.already_registered).toBe(1); expect(stored.length).toBe(1)
    // 다른 출처 같은 글
    const c = res(); await handler(req([{ ...item, source: 'daangn', source_id: 'z' }]) as any, c as any)
    expect(c.body.inserted).toBe(0); expect(stored.length).toBe(1)
  })
  it('열쇠가 틀리면 401, 설정이 없으면 503', async () => {
    vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'o'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
    const a = res(); await handler(req([item], 'bad') as any, a as any); expect(a.code).toBe(401)
    vi.stubEnv('INGEST_TOKEN', ''); const b = res(); await handler(req([item]) as any, b as any); expect(b.code).toBe(503)
  })
})
