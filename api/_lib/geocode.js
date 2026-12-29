// 주소 → 좌표 공통 함수(회원 화면용 api/geocode.js와 수집 입구 api/ingest.js가 같이 쓴다). 건물·업체·번지 수준만 채택, 대략 위치(동네·도시 중심)는 거절.
// 순서(대표 2026-12-14): 카카오 주소 검색(무료, 하루 10만 건) → 못 찾거나 카카오 장애일 때만 Google 장소 검색. 찾은 좌표는 수집 입구가 우리 주소 DB(address_points)에 쌓는다.

/** 카카오 주소 검색: 도로명·지번 '번지까지' 맞은 주소만(address_type ROAD_ADDR·REGION_ADDR). 동네·도로만 맞은 결과, 서로 다른 곳이 여럿 나온 결과는 못 찾음. */
export async function kakaoAddress(address, key) {
  if (!key) return { error: 'unavailable' }
  const query = String(address ?? '').split(/[,(]/)[0].replace(/\s+/g, ' ').trim() // 동·호수·괄호는 빼고 건물 주소만
  if (!query) return { error: 'not_found' }
  const r = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?analyze_type=exact&size=5&query=${encodeURIComponent(query)}`, {
    signal: AbortSignal.timeout(8000), headers: { Authorization: `KakaoAK ${key}` },
  }).catch(() => null)
  if (!r?.ok) return { error: 'upstream_failed', status: r?.status ?? 'network' }
  const j = await r.json().catch(() => null)
  const docs = (Array.isArray(j?.documents) ? j.documents : []).filter((d) => ['ROAD_ADDR', 'REGION_ADDR'].includes(d?.address_type))
  const pts = docs.map((d) => ({ lat: Number(d.y), lng: Number(d.x), formatted: d.road_address?.address_name || d.address_name || '' })).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
  if (!pts.length || pts.some((p) => p.lat !== pts[0].lat || p.lng !== pts[0].lng)) return { error: 'not_found' }
  return pts[0]
}

/** 주소 자동 완성(등록 화면): 일부만 쳐도 번지까지 맞은 주소를 전체 주소로 돌려준다. 동네·도로만 맞은 결과는 빼며, 고르는 것은 사람이 한다. */
export async function suggestAddresses(text, key) {
  if (!key) return { error: 'unavailable' }
  const r = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?analyze_type=similar&size=10&query=${encodeURIComponent(String(text).trim())}`, {
    signal: AbortSignal.timeout(8000), headers: { Authorization: `KakaoAK ${key}` },
  }).catch(() => null)
  if (!r?.ok) return { error: 'upstream_failed' }
  const j = await r.json().catch(() => null)
  const items = (Array.isArray(j?.documents) ? j.documents : []).filter((d) => ['ROAD_ADDR', 'REGION_ADDR'].includes(d?.address_type)).map((d) => ({
    road: d.road_address?.address_name ?? '', jibun: d.address?.address_name ?? '', building: d.road_address?.building_name ?? '',
    region: (d.road_address ?? d.address)?.region_1depth_name ?? '', lat: Number(d.y), lng: Number(d.x),
  })).filter((x) => (x.road || x.jibun) && x.lat && x.lng)
  return { items }
}

/** Google 장소 검색(보조). */
export async function geocodeAddress(address, key) {
  if (!key) return { error: 'unavailable' }
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, Referer: process.env.GEOCODE_REFERER || 'https://korea-site-psi.vercel.app/', 'X-Goog-FieldMask': 'places.location,places.formattedAddress,places.types' },
    body: JSON.stringify({ textQuery: address, pageSize: 1 }),
  }).catch(() => null)
  if (!r?.ok) return { error: 'upstream_failed', status: r?.status ?? 'network' } // 장애 원인(429 한도·403 열쇠 등)을 실행 요약에서 가르기 위해 응답 번호만 남김
  const j = await r.json().catch(() => null); const hit = j?.places?.[0]; const loc = hit?.location
  const types = hit?.types ?? []
  const exact = types.some((t) => ['street_address', 'premise', 'subpremise', 'establishment', 'point_of_interest'].includes(t))
  if (typeof loc?.latitude !== 'number' || typeof loc?.longitude !== 'number' || !exact) return { error: 'not_found' }
  return { lat: loc.latitude, lng: loc.longitude, formatted: hit.formattedAddress ?? '' }
}

/** 카카오 → Google 순서로 찾는다. 결과에 찾은 곳(by: kakao|google)을 붙인다. 둘 다 열쇠가 없으면 unavailable, 하나라도 장애였고 못 찾았으면 upstream_failed. */
export async function findCoords(address, { kakaoKey, googleKey } = {}) {
  const k = await kakaoAddress(address, kakaoKey)
  if (!k.error) return { ...k, by: 'kakao' }
  const g = await geocodeAddress(address, googleKey)
  if (!g.error) return { ...g, by: 'google' }
  if (k.error === 'unavailable' && g.error === 'unavailable') return { error: 'unavailable' }
  const failed = [k, g].find((x) => x.error === 'upstream_failed')
  return failed ? { error: 'upstream_failed', ...(failed.status ? { status: `${failed === k ? 'kakao' : 'google'}:${failed.status}` } : {}) } : { error: 'not_found' }
}
