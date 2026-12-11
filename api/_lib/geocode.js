// 주소 → 좌표 공통 함수(회원 화면용 api/geocode.js와 수집 입구 api/ingest.js가 같이 쓴다). 건물·업체·번지 수준만 채택, 대략 위치(동네·도시 중심)는 거절.
export async function geocodeAddress(address, key) {
  if (!key) return { error: 'unavailable' }
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, Referer: process.env.GEOCODE_REFERER || 'https://korea-site-psi.vercel.app/', 'X-Goog-FieldMask': 'places.location,places.formattedAddress,places.types' },
    body: JSON.stringify({ textQuery: address, pageSize: 1 }),
  }).catch(() => null)
  if (!r?.ok) return { error: 'upstream_failed' }
  const j = await r.json().catch(() => null); const hit = j?.places?.[0]; const loc = hit?.location
  const types = hit?.types ?? []
  const exact = types.some((t) => ['street_address', 'premise', 'subpremise', 'establishment', 'point_of_interest'].includes(t))
  if (typeof loc?.latitude !== 'number' || typeof loc?.longitude !== 'number' || !exact) return { error: 'not_found' }
  return { lat: loc.latitude, lng: loc.longitude, formatted: hit.formattedAddress ?? '' }
}
