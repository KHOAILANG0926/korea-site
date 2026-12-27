import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from '../../api/ingest.js'
import closeOld from '../../api/close-old-jobs.js'
import { facebookOf } from '../../src/platform/listings/contacts'
import { phoneOf } from '../../src/platform/listings/jobInfo'
import { imageType, photoUrls } from '../../api/_lib/used.js'

// 모임 글의 개인 중고 물건(대표 2026-12-26 "중고거래"): 사진을 우리 보관함으로 옮기고, 번호가 없으면 글쓴이 Facebook으로 연락한다.
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]); const cdn = 'https://scontent-ssn1-1.xx.fbcdn.net/v/t39/a.jpg?oh=1'
const res = () => { const r: any = {}; r.status = (c: number) => { r.code = c; return r }; r.json = (b: unknown) => { r.body = b; return r }; return r }
const send = async (items: unknown[]) => { const r = res(); await handler({ method: 'POST', headers: { authorization: 'Bearer t0k' }, body: { items } } as any, r); return r.body }
const used = { source: 'facebook', kind: 'used', source_id: 'u1', title: 'Tủ lạnh mini', price: '50k', region: '경기', condition: 'còn mới 90%', posted_on: '2026-12-25', photos: [cdn], facebook: '100012345678901', text: 'Mình về nước pass tủ lạnh mini 50k, ở Suwon, ib mình' }
let rows: any[] = []; let uploads: { url: string; type: string }[] = []; let photo: Uint8Array = jpg
beforeEach(() => {
  rows = []; uploads = []; photo = jpg
  vi.stubEnv('INGEST_TOKEN', 't0k'); vi.stubEnv('INGEST_OWNER_ID', 'owner-1'); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'k'); vi.stubEnv('VITE_SUPABASE_URL', 'https://db.test')
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => {
    if (u.includes('.fbcdn.net')) { expect(init.redirect).toBe('error'); expect(init.headers).toBeUndefined(); return { ok: true, headers: new Headers(), arrayBuffer: async () => photo.buffer } }
    if (u.includes('/storage/v1/')) { uploads.push({ url: u, type: init.headers['content-type'] }); return { ok: true } }
    if (init?.method === 'POST') { const b = JSON.parse(init.body); const k = (o: object) => Object.keys(o).sort().join(); if (b.some((o: object) => k(o) !== k(b[0]))) return { ok: false }; rows.push(...b); return { ok: true } }
    return { ok: true, json: async () => rows.filter((r) => u.includes(r.attrs.source_key)).map((r) => ({ attrs: r.attrs })) }
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('중고 물건 등록', () => {
  it('사진·값·지역·상태·글쓴이 Facebook으로 공개, 위치·회사는 찾지 않고 Facebook 사진 주소는 남기지 않는다', async () => {
    expect(await send([used])).toMatchObject({ inserted: 1, published: 1 })
    const [x] = rows; const mine = `https://db.test/storage/v1/object/public/media/owner-1/fb/${x.attrs.source_key}-0.jpg`
    expect(x).toMatchObject({ kind: 'used', title: 'Tủ lạnh mini', price: '50k', city: '경기', image_url: mine, address: '', lat: null, hidden: false, expires_at: null, always_open: false })
    expect(x.attrs).toMatchObject({ images: [mine], fb: '100012345678901', condition: 'còn mới 90%', posted_on: '2026-12-25', apply: { channels: ['facebook'] } })
    expect(uploads).toEqual([{ url: `https://db.test/storage/v1/object/media/owner-1/fb/${x.attrs.source_key}-0.jpg`, type: 'image/jpeg' }]); expect(JSON.stringify(x)).not.toMatch(/fbcdn|facebook\.com/)
    expect(await send([used])).toMatchObject({ inserted: 0, skipped: { already_registered: 1 } }); expect(uploads).toHaveLength(1) // 같은 글은 사진도 다시 받지 않는다
  })
  it('일자리와 한 묶음으로 보내도 등록되고, 사진도 값도 없으면 숨김, 연락처가 없으면 받지 않는다', async () => {
    photo = new TextEncoder().encode('<html>login</html>') // 그림이 아닌 답은 옮기지 않는다
    const b = await send([{ ...used, price: '' }, { ...used, source_id: 'u2' }, { ...used, source_id: 'u3', facebook: '' }, { source: 'facebook', source_id: 'j1', job: '홀서빙', region: '서울', text: '서울 홀서빙 구함 010-1234-5678' }])
    expect(await send([{ ...used, source_id: 'm', address: '효창공원역', text: 'Pass máy massage chân 50k' }, { ...used, source_id: 'c', text: 'Pass tủ lạnh, đặt cọc trước 20k giữ hàng' }])).toMatchObject({ published: 1, hidden_reasons: { suspect_fee: 1 } })
    expect(b).toMatchObject({ inserted: 3, published: 2, hidden_reasons: { no_photo_price: 1 }, skipped: { no_contact: 1 } }); expect(b.photos.kept ?? 0).toBe(0); expect(JSON.stringify(b)).not.toMatch(/fbcdn/); expect(uploads).toHaveLength(0)
  })
  it('공개된 중고 글에는 언제나 누를 연락 단추가 있다: 연락처 칸 번호 → 전화, 본문에만 번호 → 글쓴이 Facebook, 둘 다 안 되면 받지 않음', async () => {
    const text = 'Pass tủ lạnh 50k, gọi 010-1234-5678'
    const b = await send([{ ...used, source_id: 'p', contact: '010-1234-5678', text }, { ...used, source_id: 'q', title: 'Nồi cơm', text: 'Pass nồi cơm, zalo +84 912 345 678' }, { ...used, source_id: 'r', facebook: '', text }, { ...used, source_id: 's', facebook: '', contact: '+84 912 345 678', text }])
    expect(b).toMatchObject({ inserted: 2, published: 2, skipped: { no_contact: 2 } })
    expect(phoneOf(rows[0])).toBe('010-1234-5678'); expect(facebookOf(rows[0])).toBe(''); expect(facebookOf(rows[1])).toContain('id=100012345678901')
  })
  it('사진 주소는 Facebook 사진 서버만, 3장까지', () => {
    expect(photoUrls([cdn, cdn, 'http://a.fbcdn.net/x', 'https://fbcdn.net.evil.com/x', 'https://evil.com/?a=.fbcdn.net', 'https://a.fbcdn.net:8443/x', 'https://u@a.fbcdn.net/x', 'x', ...[1, 2, 3].map((n) => `https://a.fbcdn.net/${n}`)])).toEqual([cdn, 'https://a.fbcdn.net/1', 'https://a.fbcdn.net/2'])
    expect(photoUrls('x')).toEqual([]); expect(imageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0]))).toEqual(['image/png', 'png']); expect(imageType(Buffer.from('<svg></svg>....'))).toBeNull()
  })
  it('오래된 중고 물건도 자동 마감 대상', async () => {
    const asked: string[] = []; vi.stubGlobal('fetch', vi.fn(async (u: string) => { asked.push(u); return { ok: true, json: async () => [] } }))
    await closeOld({ headers: {} } as any, res()); expect(asked[0]).toContain('kind=in.(job,used,room)')
  })
})
