import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import handler from '../../api/ingest.js'

// 자동 수집 → 등록 → 공개 → 마감 전체 흐름(운영 DB 없이). 가짜 DB는 PostgREST 요청(조회·등록·수정)을 받아 줄을 들고 있고,
// '이용자에게 보이는가'는 운영 DB 공개 규칙(listings_select RLS: 숨김 아님 + 마감 전)과 같은 식으로 계산한다(그 규칙 자체는 supabase/tests 시험이 확인).
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const send = async (items: unknown[]) => { const r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t0k' }, body: { items } } as any, r as any); return r }
const work24 = JSON.parse(readFileSync(new URL('./items/work24-k130232612120001.json', import.meta.url), 'utf8'))[0]

let rows: any[] = []
const visible = () => rows.filter((r) => !r.hidden && (!r.expires_at || Date.parse(r.expires_at) > Date.now()))
beforeEach(() => {
  rows = []
  vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'owner-1'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test'); vi.stubEnv('GOOGLE_PLACES_API_KEY', 'g')
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    const url = decodeURIComponent(u)
    if (url.includes('places.googleapis.com')) { const q = JSON.parse(init.body).textQuery; return { ok: true, json: async () => ({ places: q.includes('미음국제4로') || q.includes('남동대로') ? [{ location: { latitude: 35.1, longitude: 128.8 }, formattedAddress: q, types: ['establishment'] }] : [] }) } }
    if (init?.method === 'POST') { rows.push(...JSON.parse(init.body)); return { ok: true } }
    if (init?.method === 'PATCH') {
      const k = /source_key=eq\.(\w+)/.exec(url)![1]; const body = JSON.parse(init.body)
      const neq = /expires_at\.neq\.([^),]+)/.exec(url)?.[1]; const gt = /expires_at\.gt\.([^),]+)/.exec(url)?.[1]
      const hit = rows.filter((r) => r.attrs.source_key === k && r.owner_id === 'owner-1' && (neq ? r.expires_at !== neq : gt ? !r.expires_at || r.expires_at > gt : true))
      hit.forEach((r) => Object.assign(r, body)); return { ok: true, json: async () => hit }
    }
    const field = /attrs->>(\w+)=in\.\(([^)]*)\)/.exec(url)!; const vals = field[2].split(',')
    return { ok: true, json: async () => rows.filter((r) => vals.includes(r.attrs[field[1]])).map((r) => ({ attrs: r.attrs })) }
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('수집 → 등록 → 공개 → 마감', () => {
  it('공공 기관 공고(고용24 시험 항목): 회사·급여·좌표 확인 → 공개, 신뢰도 high, 지원 방식 = 연락처, 원문 URL 없음', async () => {
    const r = await send([{ ...work24, deadline: '2099-12-26' }])
    expect(r.body).toMatchObject({ inserted: 1, published: 1 })
    const [x] = rows
    expect(visible()).toHaveLength(1); expect(x.attrs.source_type).toBe('official'); expect(x.attrs.trust.level).toBe('high')
    expect(x.attrs.apply).toEqual({ method: 'contact', channels: ['phone'] }); expect(x.attrs.raw_hash).toMatch(/^[0-9a-f]{32}$/)
    expect(JSON.stringify(x)).not.toMatch(/https?:\/\//)
  })
  it('같은 글 다시 수집 = 등록 안 함, 원문이 바뀌면 건수만 알림(덮어쓰지 않음), 출처에서 마감되면 마감 → 목록에서 빠짐(지우지 않음)', async () => {
    await send([work24])
    const again = await send([work24]); expect(again.body.inserted).toBe(0); expect(again.body.skipped.already_registered).toBe(1); expect(again.body.changed).toBe(0)
    const edited = await send([{ ...work24, text: `${work24.text}\n(수정) 모집 인원 3명` }]); expect(edited.body.changed).toBe(1); expect(rows[0].description).not.toContain('(수정)')
    expect(visible()).toHaveLength(1)
    const closed = await send([{ source: 'work24', source_id: work24.source_id, status: 'closed' }]); expect(closed.body.closed).toBe(1)
    expect(rows).toHaveLength(1); expect(visible()).toHaveLength(0)
    expect((await send([{ source: 'work24', source_id: work24.source_id, status: 'closed' }])).body.closed).toBe(0) // 이미 마감된 글은 다시 고치지 않음
  })
  it('이미 마감된 공고는 등록하지 않고, 마감일이 지나면 공개 규칙이 목록에서 뺀다', async () => {
    expect((await send([{ ...work24, deadline: '2020-01-01' }])).body.skipped.expired).toBe(1)
    await send([{ ...work24, source_id: 'soon', deadline: '2099-01-01' }]); expect(visible()).toHaveLength(1)
    rows[0].expires_at = new Date(Date.now() - 1000).toISOString(); expect(visible()).toHaveLength(0)
  })
  it('다른 출처의 같은 공고(연락처+회사+지역+제목)는 한 건만', async () => {
    await send([work24]); const r = await send([{ ...work24, source: 'facebook', source_id: 'fb1' }])
    expect(r.body.inserted).toBe(0); expect(rows).toHaveLength(1)
  })
  it('허위 의심·목록에 없는 출처는 숨김+이유(지우지 않음), 신뢰도 low', async () => {
    const text = '회사명: 가나다산업\n근무지: 인천 남동구 남동대로 123\n월급 300만원\n교육비 20만원 선입금 후 출근\n문의 010-1234-5678'
    const r = await send([{ source: 'facebook', source_id: 's1', text }, { source: 'newsite', source_id: 'n1', text: text.replace('교육비 20만원 선입금 후 출근', '4대보험').replace('가나다산업', '라마바물류').replace('010-1234-5678', '010-9876-5432') }])
    expect(r.body).toMatchObject({ inserted: 2, published: 0 })
    expect(rows[0].attrs.review).toEqual(['suspect_fee']); expect(rows[0].attrs.trust.level).toBe('low')
    expect(rows[1].attrs.review).toEqual(['unknown_source']); expect(rows[1].attrs.source_type).toBe('unknown')
    expect(visible()).toHaveLength(0)
  })
})
