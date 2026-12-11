// 수집 데이터 등록 입구(서버 함수). 수집기(노트북·Actions)가 POST로 보낸다. 모든 수집 경로가 이 입구 하나만 쓴다.
// 서버 환경변수(Vercel): INGEST_TOKEN(수집 전용 열쇠), INGEST_OWNER_ID(등록자로 쓸 관리자 프로필 id), SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL.
// 들어온 글은 숨김(hidden)으로 등록한다 — 회사·급여·근무지·직무 판독/검증 단계가 붙기 전에는 공개하지 않는다(관리자 화면에서 복구=공개). 하나라도 없으면 503. 열쇠는 '등록'만 가능(읽기·삭제 경로 없음), 막고 싶으면 INGEST_TOKEN만 바꾸면 된다.
import { timingSafeEqual } from 'node:crypto'
import { planBatch } from './_lib/ingest.js'

const MAX_ITEMS = 50
const same = (a, b) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const token = process.env.INGEST_TOKEN; const owner = process.env.INGEST_OWNER_ID
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY; const url = process.env.VITE_SUPABASE_URL
  if (!token || !owner || !key || !url) return res.status(503).json({ error: 'unavailable' })
  const given = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? ''
  if (!given || !same(given, token)) return res.status(401).json({ error: 'unauthorized' })
  const items = req.body?.items
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) return res.status(400).json({ error: 'bad_request', max: MAX_ITEMS })

  const { rows, skipped } = planBatch(items)
  const H = { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' }
  // 이미 등록된 글(같은 출처·같은 글)은 다시 넣지 않는다.
  const keys = rows.map((r) => r.attrs.source_key)
  let have = new Set()
  if (keys.length) {
    const q = await fetch(`${url}/rest/v1/listings?select=attrs&attrs-%3E%3Esource_key=in.(${keys.join(',')})`, { headers: H }).catch(() => null)
    if (!q?.ok) return res.status(502).json({ error: 'lookup_failed' })
    have = new Set((await q.json()).map((x) => x.attrs?.source_key))
  }
  const fresh = rows.filter((r) => !have.has(r.attrs.source_key))
  if (have.size) skipped.already_registered = have.size
  let inserted = 0
  if (fresh.length) {
    const ins = await fetch(`${url}/rest/v1/listings`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify(fresh.map((r) => ({ ...r, owner_id: owner, hidden: true }))) }).catch(() => null)
    if (!ins?.ok) return res.status(502).json({ error: 'insert_failed' })
    inserted = fresh.length
  }
  return res.status(200).json({ received: items.length, inserted, skipped })
}
