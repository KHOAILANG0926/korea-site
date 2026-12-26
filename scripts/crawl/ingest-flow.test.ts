import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import handler from '../../api/ingest.js'

// 자동 수집 → 등록 → 공개 → 마감 전체 흐름(운영 DB 없이). 가짜 DB는 PostgREST 요청(조회·등록·수정)을 받아 줄을 들고 있고,
// '이용자에게 보이는가'는 운영 DB 공개 규칙(listings_select RLS: 숨김 아님 + 마감 전)과 같은 식으로 계산한다(그 규칙 자체는 supabase/tests 시험이 확인).
const res = () => { const r: any = { code: 0, body: null }; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const send = async (items: unknown[]) => { const r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t0k' }, body: { items } } as any, r as any); return r }
const work24General = JSON.parse(readFileSync(new URL('./items/work24-k130232612120001.json', import.meta.url), 'utf8'))[0]
// 고용24는 외국인 채용 조건이 적힌 공고만 받는다(대표 2026-12-20) — 흐름 시험은 같은 공고에 조건 한 줄을 붙여 쓴다
const work24 = { ...work24General, text: `${work24General.text}\n고용허가제: 내국인 구인 노력 기간 이후 고용허가제 대상 외국인 채용 예정` }

let rows: any[] = []
const places = { calls: 0, lookups: 0, kakao: 0 }
let points: any[] = [] // 우리 주소 DB(address_points)
const visible = () => rows.filter((r) => !r.hidden && (!r.expires_at || Date.parse(r.expires_at) > Date.now()))
// 시험 공고의 마감일(2026-12-26)이 지나도 결과가 같도록 날짜를 수집한 때로 고정한다
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T03:00:00Z') })
  rows = []; points = []; places.calls = 0; places.lookups = 0; places.kakao = 0
  vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'owner-1'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test'); vi.stubEnv('GOOGLE_PLACES_API_KEY', 'g')
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    const url = decodeURIComponent(u)
    if (url.includes('places.googleapis.com')) { places.calls++; const q = JSON.parse(init.body).textQuery; return { ok: true, json: async () => ({ places: q.includes('미음국제4로') || q.includes('남동대로') ? [{ location: { latitude: 35.1, longitude: 128.8 }, formattedAddress: q, types: ['establishment'] }] : [] }) } }
    if (url.includes('keyword.json')) { places.kakao++; return { ok: true, json: async () => ({ documents: url.includes('query=논현역') ? [{ place_name: '논현역 7호선', address_name: '서울 강남구 논현동', x: '127.02', y: '37.51' }] : [] }) } }
    if (url.includes('dapi.kakao.com')) { places.kakao++; expect(init.headers.Authorization).toBe('KakaoAK kk'); const q = /query=([^&]+)/.exec(url)![1]; expect(q).not.toMatch(/[,(]/); return { ok: true, json: async () => ({ documents: q.includes('미음국제4로') ? [{ address_type: 'ROAD_ADDR', x: '128.81', y: '35.11', address_name: q, road_address: { address_name: q } }] : q.includes('모호로') ? [{ address_type: 'ROAD', x: '127', y: '37', address_name: q }] : [] }) } }
    if (url.includes('/address_points')) {
      if (init?.method === 'POST') { const b = JSON.parse(init.body); expect(url).toContain('on_conflict=key'); if (!points.some((p) => p.key === b.key)) points.push(b); return { ok: true } }
      places.lookups++; const k = /key=eq\.([^&]+)/.exec(url)![1]; return { ok: true, json: async () => points.filter((p) => p.key === k).slice(0, 1).map((p) => ({ lat: p.lat, lng: p.lng, source: p.source })) }
    }
    if (init?.method === 'POST') {
      // 실제 PostgREST처럼: 묶음의 줄마다 칸 이름이 같아야 한다(다르면 400 PGRST102)
      const body = JSON.parse(init.body); const keys = (o: object) => Object.keys(o).sort().join()
      if (body.some((o: object) => keys(o) !== keys(body[0]))) return { ok: false, status: 400 }
      rows.push(...body); return { ok: true }
    }
    if (init?.method === 'PATCH' && url.includes('id=eq.') && url.includes('updated_at=eq.')) {
      const id = /[?&]id=eq\.([^&]+)/.exec(url)![1]; const at = /updated_at=eq\.([^&]+)/.exec(url)![1]; const hit = rows.filter((r) => r.id === id && r.updated_at === at)
      hit.forEach((r) => Object.assign(r, JSON.parse(init.body))); return { ok: true, json: async () => hit }
    }
    if (init?.method === 'PATCH') {
      const k = /source_key=eq\.(\w+)/.exec(url)![1]; const body = JSON.parse(init.body)
      const neq = /expires_at\.neq\.([^),]+)/.exec(url)?.[1]; const gt = /expires_at\.gt\.([^),]+)/.exec(url)?.[1]
      const hit = rows.filter((r) => r.attrs.source_key === k && r.owner_id === 'owner-1' && (neq ? r.expires_at !== neq : gt ? !r.expires_at || r.expires_at > gt : true))
      hit.forEach((r) => Object.assign(r, body)); return { ok: true, json: async () => hit }
    }
    if (url.includes('select=id,lat')) { const k = /source_key=eq\.(\w+)/.exec(url)![1]; return { ok: true, json: async () => rows.filter((r) => r.attrs.source_key === k).map((r) => structuredClone(r)) } }
    const field = /attrs->>(\w+)=in\.\(([^)]*)\)/.exec(url)!; const vals = field[2].split(',')
    return { ok: true, json: async () => rows.filter((r) => vals.includes(r.attrs[field[1]])).map((r) => ({ attrs: r.attrs })) }
  }))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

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
    const r = await send([{ source: 'facebook', source_id: 's1', text, job: '생산', region: '인천' }, { source: 'newsite', source_id: 'n1', text: text.replace('교육비 20만원 선입금 후 출근', '4대보험').replace('가나다산업', '라마바물류').replace('010-1234-5678', '010-9876-5432') }])
    expect(r.body).toMatchObject({ inserted: 2, published: 0 })
    expect(rows[0].attrs.review).toEqual(['suspect_fee']); expect(rows[0].attrs.trust.level).toBe('low')
    expect(rows[1].attrs.review).toEqual(['unknown_source']); expect(rows[1].attrs.source_type).toBe('unknown')
    expect(visible()).toHaveLength(0)
  })

  it('위치를 찾은 공고와 못 찾은 공고를 한 묶음에 보내도 모두 등록(칸 구성이 같음 — 2026-12-14 운영 502 재발 방지)', async () => {
    const r = await send([{ ...work24, deadline: '2099-12-26' }, { ...work24, source_id: 'nf1', title: '위치 모름', company: '다라마식품', address: '서울 중구 모호로 9', region: '서울' }])
    expect(r.body).toMatchObject({ inserted: 2, published: 1 }); expect(rows[1].lat).toBeNull(); expect(rows[1].attrs.review).toContain('location_not_found')
  })
  it('같은 사업장(같은 주소 글자)은 지도 검색 한 번: 같은 묶음 안에서도, 다음 수집에서도 확인된 좌표를 다시 씀', async () => {
    const a = { ...work24, deadline: '2099-12-26' }
    const b = { ...work24, source_id: 'same-site-2', title: '같은 회사 다른 직무', text: work24.text.replace('010', '011'), contact: undefined }
    const r1 = await send([a, { ...b, source_id: 'same-site-1', title: '같은 회사 세 번째 직무', text: `${b.text}\n야간` }])
    expect(r1.body.located).toMatchObject({ searched: 1, reused: 1 }); expect(places.calls).toBe(1)
    const r2 = await send([b]); expect(r2.body.located).toMatchObject({ searched: 0, reused: 1 }); expect(places.calls).toBe(1)
    const last = rows.at(-1); expect([last.lat, last.lng]).toEqual([rows[0].lat, rows[0].lng]); expect(last.attrs.geo).toBe('reused'); expect(rows[0].attrs.geo).toBe('search')
  })
  it('같은 건물(도로명+건물번호)은 호수·층·괄호가 달라도 다시 검색하지 않음, 다른 건물번호는 따로 검색', async () => {
    const r1 = await send([{ ...work24, deadline: '2099-12-26' }]); expect(r1.body.located).toMatchObject({ searched: 1, reused: 0 })
    expect(rows[0].attrs.site_key).toBe('부산|강서구|미음국제4로|23')
    const same = { ...work24, source_id: 'bld-2', title: '같은 건물 2층 다른 회사', address: '부산광역시 강서구 미음국제4로 23, 2층 201호 (미음동)', text: work24.text.replace('010', '011') }
    const r2 = await send([same]); expect(r2.body.located).toMatchObject({ searched: 0, reused: 1 }); expect(places.calls).toBe(1)
    expect([rows.at(-1).lat, rows.at(-1).lng]).toEqual([rows[0].lat, rows[0].lng])
    const other = { ...work24, source_id: 'bld-3', title: '옆 건물', address: '부산광역시 강서구 미음국제4로 25', text: work24.text.replace('010', '012') }
    const r3 = await send([other]); expect(r3.body.located).toMatchObject({ searched: 1, reused: 0 }); expect(places.calls).toBe(2)
  })
  it('우리 주소 DB: 찾은 좌표를 쌓고 기한 없이 다시 씀(공고 줄이 없어도, 오래된 좌표도) — 30일 제한 없음', async () => {
    await send([{ ...work24, deadline: '2099-12-26' }])
    expect(points).toHaveLength(1)
    expect(points[0]).toMatchObject({ key: '부산|강서구|미음국제4로|23', lat: 35.1, lng: 128.8, source: 'google', address: work24.address ?? rows[0].address })
    expect(points[0].history).toEqual([{ event: 'found', by: 'google', at: points[0].found_at, via: 'ingest' }]) // 최초 출처·찾은 시각·이력
    expect(rows[0].attrs.geo_src).toBe('google')
    rows = [] // 공고가 지워져도(또는 다른 출처 공고여도) 주소 DB만으로 재사용
    points[0].created_at = '2020-01-01T00:00:00Z' // 오래된 좌표
    const again = { ...work24, source_id: 'geo-2', title: '같은 건물 다른 직무', text: work24.text.replace('010', '011') }
    const r = await send([again]); expect(r.body.located).toMatchObject({ searched: 0, reused: 1 }); expect(places.calls).toBe(1)
    expect(rows.at(-1).attrs.geo).toBe('reused'); expect(rows.at(-1).attrs).not.toHaveProperty('geo_at')
    expect(rows.at(-1).attrs.geo_src).toBe('google') // 재사용해도 최초 출처는 그대로(우리 것으로 바뀌지 않음)
  })
  it('카카오 먼저: 카카오가 번지까지 찾으면 Google을 부르지 않고 카카오 좌표를 쌓음', async () => {
    vi.stubEnv('KAKAO_REST_KEY', 'kk')
    const r = await send([{ ...work24, deadline: '2099-12-26' }])
    expect(r.body.located).toEqual({ searched: 1, reused: 0, kakao: 1, google: 0 }); expect(places.kakao).toBe(1); expect(places.calls).toBe(0)
    expect([rows[0].lat, rows[0].lng]).toEqual([35.11, 128.81]); expect(rows[0].hidden).toBe(false); expect(points[0]).toMatchObject({ source: 'kakao', lat: 35.11 }); expect(points[0].history[0]).toMatchObject({ event: 'found', by: 'kakao' }); expect(rows[0].attrs.geo_src).toBe('kakao')
    const again = await send([{ ...work24, source_id: 'k-2', title: '같은 건물 다른 직무', text: work24.text.replace('010', '011') }])
    expect(again.body.located).toMatchObject({ searched: 0, reused: 1 }); expect(places.kakao).toBe(1); expect(rows.at(-1).attrs.geo_src).toBe('kakao')
  })
  it('카카오가 못 찾거나 도로·동네까지만 맞으면 Google로, 둘 다 못 찾으면 숨김(대략 위치로 대신하지 않음, DB에 쌓지 않음)', async () => {
    vi.stubEnv('KAKAO_REST_KEY', 'kk')
    const t = (id: string, addr: string) => ({ source: 'work24', source_id: id, text: `회사명: 가나다산업\n외국인 채용 가능\n근무지: ${addr}\n월급 300만원\n문의 010-1234-56${id.slice(-2)}` })
    const r = await send([t('g-11', '인천 남동구 남동대로 123'), t('g-12', '서울 중구 모호로 9'), t('g-13', '어딘가 모르는 곳 1')])
    expect(r.body.located).toMatchObject({ searched: 3, kakao: 0, google: 1 }); expect(places.kakao).toBe(3); expect(places.calls).toBe(3)
    expect(rows.find((x) => x.address?.includes('모호로')).attrs.review).toContain('location_not_found')
    expect(points.map((p) => p.source)).toEqual(['google'])
  })

})

// 커뮤니티 일자리(Facebook 베트남인 그룹, 대표 2026-12-23): 하는 일 + 지역 + 전화번호면 공개, 없는 값은 비워 둠, 의심 글은 숨김
describe('Facebook 일자리 공개 기준', () => {
  const fb = { source: 'facebook', source_id: 'j1', title: 'Phục vụ quán ăn – 효창공원역', job: '홀서빙', region: '서울', address: '효창공원역', contact: '010-1234-5678', text: 'Quán ở 효창공원역 cần tuyển 1 bạn 홀 알바\nLiên hệ 010-1234-5678' }
  it('회사·급여가 없어도 공개하고 지어내지 않음, 역 이름은 지도 검색을 하지 않고 핀 없음', async () => {
    const r = await send([fb]); expect(r.body).toMatchObject({ inserted: 1, published: 1 }); expect(places.calls).toBe(0)
    expect(visible()).toHaveLength(1); expect(rows[0]).toMatchObject({ price: '', lat: null, lng: null, city: '서울', address: '효창공원역' }); expect(rows[0].attrs).not.toHaveProperty('company')
  })
  it('번지까지 적힌 주소만 위치를 찾고, 못 찾으면 핀 없이 공개', async () => {
    const r = await send([{ ...fb, address: '인천 남동구 남동대로 123', region: '인천' }, { ...fb, source_id: 'j2', address: '서울 중구 모호로 9' }])
    expect(r.body).toMatchObject({ published: 2 }); expect(rows[0].lat).toBe(35.1); expect(rows[1].lat).toBeNull()
  })
  it('하는 일·지역·전화번호 중 하나라도 없으면 숨김+이유', async () => {
    await send([{ ...fb, job: '' }, { ...fb, source_id: 'j2', region: '' }, { ...fb, source_id: 'j3', contact: 'zalo: abc', text: 'Quán ở 효창공원역 cần tuyển 1 bạn 홀 알바' }])
    expect(rows.map((x) => x.attrs.review)).toEqual([['no_job'], ['no_address'], ['no_phone']]); expect(visible()).toHaveLength(0)
  })
  it('번호가 없으면 글쓴이 Facebook으로 공개(대표 2026-12-26), 번호가 있으면 쓰지 않고 번호로 바뀌면 지움', async () => {
    const text = 'Quán ở 효창공원역 cần tuyển 1 bạn 홀 알바, ib em'; const facts = { kind: '홀서빙', station: '논현역' }; const no = { ...fb, contact: '', text, facebook: '100012345678901', facts }
    expect((await send([no, { ...fb, source_id: 'j2', facebook: '100012345678901' }, { ...no, source_id: 'j3', facebook: 'https://facebook.com/x' }, { ...no, source_id: 'j4', source: 'work24' }])).body).toMatchObject({ inserted: 2, published: 2, skipped: { no_contact: 2 } })
    expect(rows[0].attrs).toMatchObject({ fb: '100012345678901', apply: { channels: ['facebook'] } }); expect(rows[0].description).toBe(text); expect(rows[1].attrs.fb).toBeUndefined()
    rows.forEach((x, i) => Object.assign(x, { id: `id${i}`, updated_at: 'u' })); await send([{ ...fb, facts }]); expect(rows[0].attrs.fb).toBeUndefined(); expect(rows[0].attrs.apply.channels).toEqual(['phone'])
  })
  it('정해진 칸: 역 근처 표시(near)·급여 모양·끝나는 날, 신뢰도는 위치 확인으로 세지 않음', async () => {
    vi.stubEnv('KAKAO_REST_KEY', 'kk'); const facts = { kind: '홀서빙', station: '논현역', pay: { unit: 'hour', min: 11000 }, days: [1, 4], end: '2099-01-02' }
    const r = await send([{ ...fb, address: '논현역', price: 'lương 11k', facts }]); expect(r.body).toMatchObject({ inserted: 1, published: 1, pending: [] })
    expect(rows[0]).toMatchObject({ price: '시급 11,000원', lat: 37.51, lng: 127.02 }); expect(rows[0].expires_at).toContain('2099-01-02'); expect(rows[0].attrs).toMatchObject({ near: '논현역', employ: 'part', facts: { days: [1, 4] } }); expect(rows[0].attrs.trust.signals).not.toContain('address_located')
  })
  it('이미 올라간 글을 칸과 함께 다시 보내면 내용·칸·위치를 맞추고 숨김은 그대로, 휴지통·관리자가 고친 글은 건드리지 않음', async () => {
    await send([fb, { ...fb, source_id: 'j2', contact: '010-9999-0000' }]); expect(rows).toHaveLength(2)
    rows.forEach((x, i) => Object.assign(x, { id: `id${i}`, updated_at: '2026-12-23T00:00:00+00:00' })); rows[0].hidden = true; rows[1].attrs.trashed = { at: 'x' }; 
    const facts = { kind: '주방 보조', station: '논현역', pay: { unit: 'hour', min: 12000 } }; const again = (id: string) => ({ ...fb, source_id: id, title: 'Phụ bếp, rửa bát – 논현역', address: '논현역', text: '다시 읽은 다른 글 010-1234-5678', facts })
    const off = await send([again('j1')]); expect(off.body).toMatchObject({ refreshed: 1, inserted: 0, pending: ['j1'] }) // 카카오 열쇠 없음 → 칸은 고치고 위치는 다음에
    vi.stubEnv('KAKAO_REST_KEY', 'kk'); const r = await send([again('j1'), again('j2')]); expect(r.body).toMatchObject({ refreshed: 1, inserted: 0, pending: [] })
    expect(rows[0]).toMatchObject({ title: 'Phụ bếp, rửa bát – 논현역', price: '시급 12,000원', lat: 37.51, hidden: true }); expect(rows[0].description).toContain('다시 읽은'); expect(rows[0].attrs).toMatchObject({ near: '논현역', facts: { kind: '주방 보조' }, source: 'facebook' }); expect(rows[1].title).toBe(fb.title)
    rows[0].title = '관리자가 고친 제목'; expect((await send([again('j1')])).body.refreshed).toBe(0); expect(rows[0].title).toBe('관리자가 고친 제목')
  })
  it('오래돼 자동 마감한 자리가 다시 올라오면 되살림 — 예전 글 다시 읽기·사람이 마감한 글은 그대로', async () => {
    const day = (d: number) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10); const facts = { kind: '홀서빙', station: '논현역' }
    const post = (id: string, d: number) => ({ ...fb, source_id: id, facts, posted_on: day(d) })
    await send([post('j1', 20), { ...post('j2', 20), contact: '010-9999-0000' }]); expect(rows[0].attrs.posted_on).toBe(day(20)); const at = new Date(Date.now() - 1000).toISOString()
    rows.forEach((x, i) => Object.assign(x, { id: `id${i}`, updated_at: 'u', expires_at: at })); rows[0].attrs.auto_closed = at; expect(visible()).toHaveLength(0)
    expect((await send([post('j1', 20)])).body).toMatchObject({ refreshed: 1, reopened: 0 }); expect(visible()).toHaveLength(0)
    expect((await send([post('j1', 1), post('j2', 1)])).body).toMatchObject({ refreshed: 2, reopened: 1, inserted: 0 })
    expect(visible().map((x) => x.id)).toEqual(['id0']); expect(rows[0].attrs).toMatchObject({ posted_on: day(1) }); expect(rows[0].attrs.auto_closed).toBeUndefined()
    await send([post('j1', 5)]); expect(rows[0].attrs.posted_on).toBe(day(1)) // 더 예전 글을 다시 보내도 늦은 게시일을 지킴
  })
  it('마사지·세금 신고 안 함·대리 출석 글은 숨김', async () => {
    await send(['Tiệm massage tuyển nữ', 'không đklt, không khai thuế', 'tìm bạn điểm danh hộ'].map((x, i) => ({ ...fb, source_id: `b${i}`, text: `${fb.text}\n${x}` })))
    expect(rows.map((x) => x.attrs.review)).toEqual([['suspect_adult'], ['suspect_unreported'], ['suspect_proxy']]); expect(visible()).toHaveLength(0)
  })
})
