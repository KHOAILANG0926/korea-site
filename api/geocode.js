// 주소 → 좌표 서버 함수. 로그인한 회원만, Google Geocoding(JOBI와 같은 1순위 공급자). 서버 환경변수: GOOGLE_MAPS_API_KEY(서버 전용), VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY.
// 키가 없으면 503(= 위치 찾기 비활성, 글 등록은 주소 글자만으로 가능). 못 찾으면 404 — 대략 위치로 대신하지 않는다.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const key = process.env.GOOGLE_MAPS_API_KEY; const url = process.env.VITE_SUPABASE_URL; const anon = process.env.VITE_SUPABASE_ANON_KEY
  if (!key || !url || !anon) return res.status(503).json({ error: 'unavailable' })
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
  if (!token) return res.status(401).json({ error: 'sign_in_required' })
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }).catch(() => null)
  if (!who?.ok) return res.status(401).json({ error: 'sign_in_required' })
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : ''
  if (address.length < 3 || address.length > 200) return res.status(400).json({ error: 'bad_request' })
  const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${key}`).catch(() => null)
  if (!r?.ok) return res.status(502).json({ error: 'upstream_failed' })
  const j = await r.json().catch(() => null); const hit = j?.status === 'OK' ? j.results?.[0] : null
  const loc = hit?.geometry?.location
  // 건물·번지 수준만 채택(지역·도시 중심 같은 대략 위치는 거절)
  const precise = hit && ['ROOFTOP', 'RANGE_INTERPOLATED', 'GEOMETRIC_CENTER'].includes(hit.geometry?.location_type) && !(hit.types ?? []).some((t) => ['locality', 'administrative_area_level_1', 'administrative_area_level_2', 'country', 'sublocality'].includes(t))
  if (!loc || !precise) return res.status(404).json({ error: 'not_found' })
  return res.status(200).json({ lat: loc.lat, lng: loc.lng, formatted: hit.formatted_address })
}
