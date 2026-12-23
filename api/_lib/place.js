// 커뮤니티 일자리 위치(대표 2026-12-23 시안·"카카오로 진행"): ① 번지 주소 → 정확한 핀 ② 가게 이름(역 근처에 그 이름이 딱 한 곳) → 정확한 핀
// ③ 역 이름만 → 역 위치를 '역 근처'로(near — 화면이 가게 위치와 다르게 그리고 안내를 붙인다). 동네·도시만 적힌 글은 지도에 찍지 않는다.
// 이름이 여러 곳이거나 시·도가 다르면 쓰지 않는다(아무 곳이나 고르지 않음).
import { distanceKm } from '../../src/platform/geo/distance.mjs'

const norm = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const pt = (d) => ({ lat: Number(d.y), lng: Number(d.x) })
const inSido = (d, sido) => String(d.address_name ?? '').startsWith(sido) || String(d.road_address_name ?? '').startsWith(sido)

/** 같은 401이라도 '허용 IP가 아님'은 열쇠가 틀린 것과 고칠 곳이 달라 구분한다. 응답 글은 남기지 않는다. */
const ipBlocked = async (r) => (r?.status === 401 && /ip mismatched/i.test(await r.text().catch(() => '')) ? ':ip' : '')

/** 카카오 장소 검색. { docs } 또는 { error }. */
async function search(query, key, extra = '') {
  if (!key) return { error: 'unavailable' }
  const r = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?size=15&query=${encodeURIComponent(query)}${extra}`, { signal: AbortSignal.timeout(8000), headers: { Authorization: `KakaoAK ${key}` } }).catch(() => null)
  if (!r?.ok) return { error: 'upstream_failed', status: `kakao:${r?.status ?? 'network'}${await ipBlocked(r)}` }
  const j = await r.json().catch(() => null)
  return { docs: (Array.isArray(j?.documents) ? j.documents : []).filter((d) => Number.isFinite(Number(d.x)) && Number.isFinite(Number(d.y))) }
}

/** 역 위치. 공식 이름과 같은 역만, 없으면 그 이름으로 시작하는 역이 한 곳뿐일 때('효창공원역' → '효창공원앞역'). 환승역 출구 차이(700m)까지는 같은 역. */
export async function findStation(station, sido, key) {
  const r = await search(station, key, '&category_group_code=SW8'); if (r.error) return r
  const name = (d) => String(d.place_name ?? '').split(' ')[0]
  const all = r.docs.filter((d) => inSido(d, sido)); const same = all.filter((d) => name(d) === station)
  const hit = same.length ? same : all.filter((d) => name(d).startsWith(station.slice(0, -1)))
  if (!hit.length || new Set(hit.map(name)).size > 1 || hit.some((d) => distanceKm(pt(hit[0]), pt(d)) > 0.7)) return { error: 'not_found' }
  return { ...pt(hit[0]), name: name(hit[0]), by: 'kakao' }
}

/** 가게 위치: 역을 알면 그 역 1.5km 안, 모르면 지점 이름('…점')까지 적힌 가게만. 이름이 맞는 곳이 딱 한 곳일 때만. */
export async function findShop(shop, sido, at, key) {
  const n = norm(shop); if (n.length < 2 || (!at && !/점$/.test(shop.trim()))) return { error: 'not_found' }
  const r = await search(shop, key, at ? `&x=${at.lng}&y=${at.lat}&radius=1500` : ''); if (r.error) return r
  const hit = r.docs.filter((d) => inSido(d, sido) && norm(d.place_name).includes(n))
  return hit.length === 1 ? { ...pt(hit[0]), address: String(hit[0].road_address_name || hit[0].address_name || ''), by: 'kakao' } : { error: 'not_found' }
}

/** 순서대로 찾는다. cache = 우리 주소 DB(get·set, 역 위치만 다시 씀). 결과 { lat, lng, by, near?, found_address? } 또는 { error }. */
export async function locateJob({ address, lot, station, shop, sido }, { locate, key, cache }) {
  let failed = null
  const keep = (g) => { if (g.error && g.error !== 'not_found') failed = g }
  if (lot) { const g = await locate(address); if (!g.error) return g; keep(g) }
  let at = null
  if (station) {
    const k = `@역|${sido}|${station}`; at = await cache.get(k)
    if (!at) { const g = await findStation(station, sido, key); if (g.error) keep(g); else { at = g; await cache.set(k, g.name, g) } }
  }
  if (shop) { const g = await findShop(shop, sido, at, key); if (!g.error) return { lat: g.lat, lng: g.lng, by: g.by, found_address: g.address }; keep(g) }
  if (at) return { lat: at.lat, lng: at.lng, by: at.by, near: station }
  return failed ?? { error: 'not_found' }
}
