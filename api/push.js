// 새 메시지 푸시 알림 서버 함수(#65 04). 보낸 사람 화면이 메시지 저장 뒤 메시지 번호로 부른다.
// DB 함수(push_targets, 서버 전용)가 '보낸 사람 본인의 메시지인지·처음인지·받는 사람(차단 제외)'을 정하고, 여기서는 암호화해 보내기만 한다.
// 서버 환경변수(Vercel): VAPID_PUBLIC_KEY·VAPID_PRIVATE_KEY·VAPID_SUBJECT(mailto: 또는 https:), SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY. 없으면 503(= 푸시 꺼짐, 메시지는 그대로).
import webpush from 'web-push'

export default async function handler(req, res, deps = { webpush }) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject, SUPABASE_SERVICE_ROLE_KEY: svc, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon } = process.env
  const ready = !!(pub && priv && subject && svc && url && anon)
  // GET: 브라우저 구독에 쓰는 공개 열쇠(공개해도 되는 값). 설정 전이면 503 → 화면은 알림 켜기 단추를 숨긴다.
  if (req.method === 'GET') return ready ? res.status(200).json({ publicKey: pub }) : res.status(503).json({ error: 'unavailable' })
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!ready) return res.status(503).json({ error: 'unavailable' })
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]
  if (!token) return res.status(401).json({ error: 'sign_in_required' })
  const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } }).catch(() => null)
  const uid = who?.ok ? (await who.json().catch(() => null))?.id : null
  if (!uid) return res.status(401).json({ error: 'sign_in_required' })
  const messageId = req.body?.messageId
  if (!Number.isSafeInteger(messageId) || messageId <= 0) return res.status(400).json({ error: 'bad_request' })

  const rpc = (fn, args) => fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: svc, Authorization: `Bearer ${svc}`, 'content-type': 'application/json' }, body: JSON.stringify(args) }).catch(() => null)
  const r = await rpc('push_targets', { m: messageId, uid })
  if (!r?.ok) return res.status(r?.status === 400 ? 403 : 502).json({ error: r?.status === 400 ? 'forbidden' : 'upstream_failed' })
  const targets = await r.json().catch(() => null)
  if (!Array.isArray(targets)) return res.status(502).json({ error: 'upstream_failed' })

  deps.webpush.setVapidDetails(subject, pub, priv)
  let sent = 0
  await Promise.all(targets.map(async (t) => {
    const payload = JSON.stringify({ title: 'Global Hub', body: t.body, link: t.link, tag: t.link })
    try { await deps.webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, payload, { TTL: 3600, urgency: 'high' }); sent++ }
    catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) await rpc('push_drop', { ep: t.endpoint }) } // 만료된 구독은 지운다
  }))
  return res.status(200).json({ sent })
}
