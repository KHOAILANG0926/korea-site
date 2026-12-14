// 주소 → 좌표 서버 함수. 로그인한 회원만, 카카오 주소 검색 → 못 찾으면 Google Places. 서버 환경변수: KAKAO_REST_KEY·GOOGLE_PLACES_API_KEY(서버 전용, 하나 이상), VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY.
// 두 열쇠가 모두 없으면 503(= 위치 찾기 비활성, 글 등록은 주소 글자만으로 가능). 못 찾으면 404 — 대략 위치로 대신하지 않는다.
import { findCoords } from './_lib/geocode.js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const kakaoKey = process.env.KAKAO_REST_KEY; const googleKey = process.env.GOOGLE_PLACES_API_KEY; const url = process.env.VITE_SUPABASE_URL; const anon = process.env.VITE_SUPABASE_ANON_KEY
  if ((!kakaoKey && !googleKey) || !url || !anon) return res.status(503).json({ error: 'unavailable' })
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
  if (!token) return res.status(401).json({ error: 'sign_in_required' })
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }).catch(() => null)
  if (!who?.ok) return res.status(401).json({ error: 'sign_in_required' })
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : ''
  if (address.length < 3 || address.length > 200) return res.status(400).json({ error: 'bad_request' })
  const { by: _by, ...g } = await findCoords(address, { kakaoKey, googleKey })
  if (g.error === 'upstream_failed') return res.status(502).json({ error: 'upstream_failed' })
  if (g.error) return res.status(404).json({ error: 'not_found' })
  return res.status(200).json(g)
}
