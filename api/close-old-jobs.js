// 오래된 커뮤니티 일자리·중고 물건·방 자동 마감(대표 2026-12-24 "자동 마감 시작"). 마감일도 상시 문구도 없는 모임 글(Facebook)은 사람을 구한 뒤에도 계속 남으므로,
// 글이 올라온 날(attrs.posted_on, 없으면 등록한 날)부터 KEEP_DAYS일이 지나면 마감한다. 지우지 않는다 — 마감 뒤에는 DB 공개 규칙이 목록에서 뺀다.
// 지어낸 마감일을 화면에 보이지 않게 미리 날짜를 넣지 않고 지난 날에만 마감한다. attrs.auto_closed가 이 마감의 표시이고, 같은 자리가 다시 올라오면 등록 입구(ingest.js)가 되살린다.
// 마감일·상시가 적힌 글, 공공 기관 공고(고용24), 직접 등록 글은 대상이 아니다. Vercel 예약 실행(vercel.json crons, 하루 1번). 여러 번 불러도 결과가 같고 건수만 답한다.
import { KEEP_DAYS, isStale } from './_lib/stale.js'

const LIMIT = 1000

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'unauthorized' })
  const url = process.env.VITE_SUPABASE_URL; const svc = process.env.SUPABASE_SERVICE_ROLE_KEY; const owner = process.env.INGEST_OWNER_ID
  if (!url || !svc || !owner) return res.status(503).json({ error: 'unavailable' })
  const h = { apikey: svc, Authorization: `Bearer ${svc}`, 'content-type': 'application/json' }
  const mine = `owner_id=eq.${encodeURIComponent(owner)}&expires_at=is.null&always_open=is.false`
  const q = await fetch(`${url}/rest/v1/listings?select=id,created_at,updated_at,attrs&${mine}&kind=in.(job,used,room)&attrs-%3E%3Esource_type=eq.community&order=created_at.asc&limit=${LIMIT}`, { headers: h }).catch(() => null)
  const rows = q?.ok ? await q.json().catch(() => null) : null
  if (!Array.isArray(rows)) return res.status(502).json({ error: 'lookup_failed' })
  const now = Date.now(); const old = rows.filter((x) => isStale(x, now))
  let closed = 0, failed = 0
  for (const x of old) {
    const at = new Date(now).toISOString()
    // 읽은 뒤 바뀐 글(updated_at)은 건드리지 않는다 — 다음 날 다시 본다
    const p = await fetch(`${url}/rest/v1/listings?id=eq.${x.id}&${mine}&updated_at=eq.${encodeURIComponent(x.updated_at)}`, { method: 'PATCH', headers: { ...h, Prefer: 'return=representation' }, body: JSON.stringify({ expires_at: at, attrs: { ...x.attrs, auto_closed: at } }) }).catch(() => null)
    const done = p?.ok ? await p.json().catch(() => null) : null
    if (Array.isArray(done) && done.length) closed++; else failed++
  }
  return res.status(failed ? 502 : 200).json({ keep_days: KEEP_DAYS, open: rows.length, closed, failed })
}
