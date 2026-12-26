// 모임 글(Facebook)의 개인 중고 물건(대표 2026-12-26 "중고거래"): 물건·값·지역·상태·사진과 연락처만 받는다. 회사·주소·위치 확인은 쓰지 않는다.
// 사진은 Facebook 사진 서버 주소가 며칠 뒤 끊기므로 등록할 때 우리 보관함(media)으로 옮긴다. 받는 곳은 사진 서버(*.fbcdn.net) 하나뿐이고, 원문 글 주소는 받지 않는다.
export const PHOTO_MAX = 3
const PHOTO_BYTES = 5 * 1024 * 1024 // media 보관함 한도와 같음

/** 받을 수 있는 사진 주소만(https + *.fbcdn.net, 앞에서 PHOTO_MAX장) */
export function photoUrls(v) {
  const out = []
  for (const x of Array.isArray(v) ? v : []) {
    let u; try { u = new URL(String(x)) } catch { continue }
    if (u.protocol === 'https:' && !u.port && !u.username && /^[a-z0-9.-]+\.fbcdn\.net$/.test(u.hostname) && !out.includes(u.href)) out.push(u.href)
  }
  return out.slice(0, PHOTO_MAX)
}
/** 파일 앞머리로 본 그림 종류(보낸 쪽이 말한 종류는 믿지 않음). 그림이 아니면 null */
export function imageType(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ['image/jpeg', 'jpg']
  if (b.length > 8 && b.subarray(0, 4).toString('latin1') === '\x89PNG') return ['image/png', 'png']
  if (b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return ['image/webp', 'webp']
  return null
}
/** 사진을 우리 보관함으로 옮기고 공개 주소를 돌려준다. 못 옮긴 사진은 뺀다(원래 주소를 화면에 내보내지 않음). tally = 옮긴 수·못 옮긴 이유별 건수(주소는 남기지 않음) */
export async function storePhotos(urls, { url, key, owner, name, tally = {} }) {
  const note = (k) => { tally[k] = (tally[k] ?? 0) + 1; return '' }
  if (!urls.length) note('none')
  const got = await Promise.all(urls.map(async (u, i) => {
    try {
      const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(10000) }); if (!r.ok) return note(`get_${r.status}`); if (Number(r.headers.get('content-length')) > PHOTO_BYTES) return note('too_big')
      const b = Buffer.from(await r.arrayBuffer()); const type = imageType(b); if (!type) return note('not_image'); if (b.length > PHOTO_BYTES) return note('too_big')
      const path = `media/${owner}/fb/${name}-${i}.${type[1]}`
      const up = await fetch(`${url}/storage/v1/object/${path}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': type[0], 'x-upsert': 'true' }, body: b })
      if (!up.ok) return note(`put_${up.status}`)
      note('kept'); return `${url}/storage/v1/object/public/${path}`
    } catch { return note('error') }
  }))
  return got.filter(Boolean)
}
