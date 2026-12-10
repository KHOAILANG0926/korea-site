// Zalo 로그인 서버 함수(JOBI api/zalo-token.js 재사용, 이 프로젝트 전용 값으로 분리). Zalo 인증 코드를 교환해 Zalo 사용자를 확인하고,
// 이 프로젝트 Supabase에 가상 이메일 계정을 만들어 1회용 로그인 토큰을 돌려준다.
// 필요한 서버 환경변수(Vercel): ZALO_APP_SECRET, SUPABASE_SERVICE_ROLE_KEY(서버 전용·브라우저로 내려가지 않음), ZALO_RELAY_URL(https), ZALO_RELAY_KEY,
// 공개값 VITE_SUPABASE_URL. 하나라도 없으면 500으로 거절한다(= Zalo 로그인 비활성).
import { createClient } from '@supabase/supabase-js'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const { code, code_verifier, app_id } = req.body ?? {}
  const appSecret = process.env.ZALO_APP_SECRET
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const url = process.env.VITE_SUPABASE_URL
  const relayUrl = process.env.ZALO_RELAY_URL
  const relayKey = process.env.ZALO_RELAY_KEY
  if (!appSecret || !serviceKey || !url || !relayUrl || !relayKey) return res.status(500).json({ error: 'Server misconfigured: missing env vars' })
  // Zalo는 베트남 밖 IP의 /me 호출을 막으므로 베트남 중계 서버를 거친다. 평문 HTTP 중계는 토큰이 노출되므로 거절한다.
  if (!relayUrl.startsWith('https://')) return res.status(503).json({ error: 'Zalo login temporarily unavailable' })
  if (!code || !code_verifier || !app_id) return res.status(400).json({ error: 'Missing required fields' })
  if (app_id !== process.env.VITE_ZALO_APP_ID) return res.status(400).json({ error: 'Unknown app' })

  const tokenRes = await fetch('https://oauth.zaloapp.com/v4/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', secret_key: appSecret },
    body: new URLSearchParams({ app_id, app_secret: appSecret, code, grant_type: 'authorization_code', code_verifier }).toString(),
  })
  const tokenData = await tokenRes.json()
  if (!tokenData.access_token) return res.status(400).json({ error: 'Zalo token exchange failed' })

  const userRes = await fetch(relayUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Relay-Key': relayKey }, body: JSON.stringify({ access_token: tokenData.access_token }) })
  const zaloUser = await userRes.json()
  if (!zaloUser.id) return res.status(400).json({ error: 'Failed to get Zalo user info' })

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  const email = `zalo_${zaloUser.id}@zalo.invalid`
  // zalo_id는 app_metadata에만 둔다(user_metadata는 본인이 고칠 수 있어 신원 근거가 못 된다 — JOBI 2026-09-26 보안 검토).
  const { error: createError } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { nickname: zaloUser.name }, app_metadata: { zalo_id: zaloUser.id } })
  if (createError && !createError.message.toLowerCase().includes('already')) return res.status(500).json({ error: 'User creation failed' })

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (linkError || !link?.properties?.hashed_token) return res.status(500).json({ error: 'Failed to generate session token' })
  // 이미 있는 계정이 이 Zalo 사용자가 만든 것이 아니면 토큰을 내주지 않는다(계정 탈취 방지).
  if (link.user?.app_metadata?.zalo_id !== zaloUser.id) return res.status(409).json({ error: 'Email already in use by a different account' })
  return res.status(200).json({ hashed_token: link.properties.hashed_token })
}
