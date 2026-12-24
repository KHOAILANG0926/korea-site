import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler, { MAX, heroJob, pickJobs } from '../../api/hero-jobs.js'

const row = (id: string, facts: any, rest: any = {}) => ({ id, address: '', attrs: { facts, ...rest.attrs }, ...(rest.address ? { address: rest.address } : {}) })
const pay = { unit: 'hour', min: 12000 }
const res = () => { const r: any = { code: 0, body: null, head: {} }; r.setHeader = (k: string, v: string) => { r.head[k] = v }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }

describe('api/hero-jobs — 베트남 사이트 배너용 한국 일자리', () => {
  beforeEach(() => { vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co'); vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon') })
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

  it('역 근처와 주소를 화면 언어 셋으로, 한글 괄호 없이', () => {
    expect(heroJob(row('a', { kind: '홀서빙', station: '미금역', pay }))).toEqual({ id: 'a', pay, role: { vi: 'Phục vụ quán ăn', ko: '홀서빙', en: 'Restaurant server' }, place: { vi: 'Gần ga Migeum', ko: '미금역 근처', en: 'Near Migeum Station' } })
    expect(heroJob(row('b', { kind: '공장 생산', pay: { unit: 'month', min: 3000000 } }, { address: '경기 화성시' }))!.place).toEqual({ vi: 'Gyeonggi Hwaseong-si', ko: '경기 화성시', en: 'Gyeonggi Hwaseong-si' })
  })
  it('급여 금액·하는 일·곳 중 하나라도 없으면 뺀다(지어내지 않음)', () => {
    for (const r of [row('1', undefined), row('2', { kind: '홀서빙', station: '미금역' }), row('3', { kind: '홀서빙', station: '미금역', pay: { note: 'nego' } }), row('4', { kind: '홀서빙', pay }), row('5', { kind: '직원 모집', station: '미금역', pay })]) expect(heroJob(r)).toBeNull()
  })
  it('같은 일은 3건까지, 모두 8건까지', () => {
    const many = ['홀서빙', '주방 조리', '청소', '농장'].flatMap((kind, k) => Array.from({ length: 5 }, (_, i) => row(`${k}-${i}`, { kind, station: '미금역', pay })))
    const out = pickJobs(many); expect(out).toHaveLength(MAX); expect(out.filter((j: any) => j.role.ko === '홀서빙')).toHaveLength(3)
  })
  it('공개 권한으로 숨김·마감 뺀 글만 읽고, 회사 이름·연락처·원문은 내보내지 않는다', async () => {
    let asked = ''; let auth = ''
    vi.stubGlobal('fetch', vi.fn(async (u: string, i: any) => { asked = decodeURIComponent(u); auth = i.headers.Authorization; return { ok: true, json: async () => [row('a', { kind: '홀서빙', station: '미금역', shop: '비밀식당', pay }, { attrs: { company: '비밀식당', extracted: { contact: '010-0000-0000' } } })] } }))
    const r = res(); await handler({ method: 'GET' } as any, r)
    expect(auth).toBe('Bearer anon'); expect(asked).toContain('hidden=is.false'); expect(asked).toContain('expires_at.gt.'); expect(asked).toContain('select=id,address,attrs')
    expect(r.code).toBe(200); expect(r.head['Access-Control-Allow-Origin']).toBe('*'); expect(JSON.stringify(r.body)).not.toMatch(/비밀식당|010-/)
  })
  it('조회 실패는 502(저장해 두지 않음), GET만', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    const r = res(); await handler({ method: 'GET' } as any, r); expect(r.code).toBe(502); expect(r.head['Cache-Control']).toBeUndefined()
    const p = res(); await handler({ method: 'POST' } as any, p); expect(p.code).toBe(405)
  })
})
