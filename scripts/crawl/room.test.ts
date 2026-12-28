import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/ingest.js'
import { cleanRoom, roomPrice } from '../../api/_lib/room.js'
import { factTitle } from '../../src/platform/listings/factsView'
import { roomPriceText, whereOf } from '../../src/platform/listings/roomInfo'

// 모임 글의 방·숙소(대표 2026-12-27): 보증금·월세·역 근처·사진·글쓴이 연락처로 올린다.
const cdn = 'https://scontent-ssn1-1.xx.fbcdn.net/v/t39/a.jpg'; const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4])
const res = () => { const r: any = {}; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const send = async (items: unknown[]) => { const r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t0k' }, body: { items } } as any, r); return r.body }
const room = { source: 'facebook', kind: 'room', source_id: 'r1', title: 'Phòng one-room – 화곡역', region: '서울', address: '화곡역', posted_on: '2026-12-26', photos: [cdn], facebook: '100012345678901',
  text: 'Nhượng nhà oneroom tầng 4 cách 화곡역 5p đi bộ. 1 tháng 420k phí quản lí 80k. Cọc 5tr, đặt cọc trước 500k', room: { roomType: 'one', deposit: 500, rent: 42, fee: 8, floor: '4', station: '화곡역' } }
let rows: any[] = []; let kakao: any[] = []
beforeEach(() => {
  rows = []; kakao = [{ place_name: '화곡역 5호선', address_name: '서울 강서구 화곡동 1', x: '126.84', y: '37.54' }]
  for (const [k, v] of Object.entries({ INGEST_TOKEN: 't0k', INGEST_OWNER_ID: 'owner-1', SUPABASE_SERVICE_ROLE_KEY: 'k', VITE_SUPABASE_URL: 'https://db.test', KAKAO_REST_KEY: 'kk' })) vi.stubEnv(k, v)
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    if (u.includes('.fbcdn.net')) return { ok: true, headers: new Headers(), arrayBuffer: async () => jpg.buffer }
    if (u.includes('dapi.kakao.com')) return { ok: true, json: async () => ({ documents: kakao }) }
    if (u.includes('/storage/v1/') || (u.includes('address_points') && init?.method === 'POST')) return { ok: true }
    if (u.includes('address_points')) return { ok: true, json: async () => [] }
    if (init?.method === 'POST') { rows.push(...JSON.parse(init.body)); return { ok: true } }
    return { ok: true, json: async () => rows.filter((r) => u.includes(r.attrs.source_key)).map((r) => ({ attrs: r.attrs })) }
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('방·숙소 등록', () => {
  it('보증금 이야기로 숨기지 않고, 역 근처 위치·사진·글쓴이 연락처로 공개한다', async () => {
    expect(await send([room])).toMatchObject({ inserted: 1, published: 1, photos: { kept: 1 } })
    const [x] = rows
    expect(x).toMatchObject({ kind: 'room', city: '서울', address: '화곡역', price: '월세 500/42', lat: 37.54, lng: 126.84, hidden: false, expires_at: null })
    expect(x.attrs).toMatchObject({ roomType: 'one', deal: 'monthly', deposit: 500, rent: 42, fee: 8, floor: '4', near: '화곡역', fb: '100012345678901', posted_on: '2026-12-26' })
    expect(JSON.stringify(x)).not.toMatch(/fbcdn/)
    expect(roomPriceText({ attrs: x.attrs, price: '' }, (k) => (k === 'jeonse' ? '전세' : '월세'))).toBe('월세 500/42'); expect(whereOf(x)).toBe('서울 화곡역'); expect(factTitle(x.title, 'ko')).toBe('원룸 – 화곡역')
    expect(await send([room])).toMatchObject({ inserted: 0, skipped: { already_registered: 1 } })
  })
  it('역을 못 찾으면 지도 없이 공개, 지역을 모르거나 사진·값이 둘 다 없으면 숨김, 연락처가 없으면 받지 않음', async () => {
    kakao = []
    const b = await send([room, { ...room, source_id: 'r2', region: '' }, { ...room, source_id: 'r3', photos: [], room: { roomType: 'one' } }, { ...room, source_id: 'r4', facebook: '' }])
    expect(b).toMatchObject({ inserted: 3, published: 1, hidden_reasons: { no_address: 1, no_photo_price: 1 }, skipped: { no_contact: 1 } }); expect(rows[0].lat).toBeNull()
  })
  it('모양이 틀린 칸은 버리고, 월세 없이 보증금만 있으면 전세로 보이지 않게 금액을 비운다', () => {
    expect(cleanRoom({ roomType: 'villa', rent: '35', deposit: 0, fee: 9999, floor: 'cao', from: '15/1', station: 'ga Hwagok' })).toEqual({ deal: 'monthly', rent: 35, deposit: 0 })
    expect(cleanRoom({ deposit: 500 })).toEqual({}); expect(roomPrice(cleanRoom({ deal: 'jeonse', deposit: 8000 }))).toBe('전세 8000'); expect(cleanRoom(null)).toEqual({})
    expect([roomPrice(cleanRoom({ rent: 65 })), roomPrice(cleanRoom({ rent: 35, deposit: 0 }))]).toEqual(['월세 65', '월세 0/35']) // 보증금을 모르는 것과 없는 것은 다르다
  })
  it('카드의 곳: 주소가 있으면 동네, 역만 있으면 지역+역', () => {
    expect(whereOf({ address: '서울 강서구 화곡로 1', city: '서울' })).toBe('서울 강서구'); expect(whereOf({ address: '', city: '대전' })).toBe('대전')
  })
})
