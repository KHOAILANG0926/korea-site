// 주소 → 좌표 서버 함수. 로그인한 회원만, Google Places(JOBI와 같은 1순위 공급자). 서버 환경변수: GOOGLE_PLACES_API_KEY(JOBI와 같은 이름, 서버 전용), VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY.
// 키가 없으면 503(= 위치 찾기 비활성, 글 등록은 주소 글자만으로 가능). 못 찾으면 404 — 대략 위치로 대신하지 않는다.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const key = process.env.GOOGLE_PLACES_API_KEY; const url = process.env.VITE_SUPABASE_URL; const anon = process.env.VITE_SUPABASE_ANON_KEY
  if (!key || !url || !anon) return res.status(503).json({ error: 'unavailable' })
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
  if (!token) return res.status(401).json({ error: 'sign_in_required' })
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }).catch(() => null)
  if (!who?.ok) return res.status(401).json({ error: 'sign_in_required' })
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : ''
  if (address.length < 3 || address.length > 200) return res.status(400).json({ error: 'bad_request' })
  // JOBI와 같은 Google Places(Text Search) — 같은 Google 프로젝트의 키를 그대로 쓸 수 있다(키에 이 사이트 주소를 허용 목록에 추가).
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST', signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, Referer: process.env.GEOCODE_REFERER || 'https://korea-site-psi.vercel.app/', 'X-Goog-FieldMask': 'places.location,places.formattedAddress,places.types' },
    body: JSON.stringify({ textQuery: address, pageSize: 1 }),
  }).catch(() => null)
  if (!r?.ok) return res.status(502).json({ error: 'upstream_failed' })
  const j = await r.json().catch(() => null); const hit = j?.places?.[0]; const loc = hit?.location
  // 건물·업체·번지 수준만 채택(지역·도시 중심 같은 대략 위치는 거절 — 대략 위치로 대신하지 않는다)
  const types = hit?.types ?? []
  const exact = types.some((t) => ['street_address', 'premise', 'subpremise', 'establishment', 'point_of_interest'].includes(t))
  const area = types.some((t) => ['locality', 'country', 'neighborhood', 'sublocality', 'sublocality_level_1', 'political'].includes(t) || t.startsWith('administrative_area'))
  if (typeof loc?.latitude !== 'number' || typeof loc?.longitude !== 'number' || !exact || (area && !exact)) return res.status(404).json({ error: 'not_found' })
  return res.status(200).json({ lat: loc.latitude, lng: loc.longitude, formatted: hit.formattedAddress ?? '' })
}
