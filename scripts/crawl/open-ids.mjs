// 다시 확인할 공개 공고 번호(고용24): 우리 사이트에 지금 공개 중인 고용24 공고의 출처 번호를 공개 열쇠로 읽는다(이용자 화면과 같은 공개 조회 — 숨김·마감 공고는 보이지 않음).
// 한 번에 n건만, 실행 시각에 따라 돌아가며 고른다(매번 같은 공고만 다시 보지 않게). 쓰기 권한 없음.
// 사용: SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/crawl/open-ids.mjs [n]  → 한 줄에 번호 하나
import { pathToFileURL } from 'node:url'

export const MAX_RECHECK = 50
export function openIdsUrl(base) {
  return `${String(base).trim().replace(/\/+$/, '')}/rest/v1/listings?select=sid:attrs-%3E%3Esource_id&attrs-%3E%3Esource=eq.work24&kind=eq.job&order=created_at.asc&limit=1000`
}
export function pickRotating(ids, n, hour = Math.floor(Date.now() / 36e5)) {
  const all = [...new Set(ids.filter((x) => /^K[A-Z0-9]{10,20}$/.test(x)))]
  if (all.length <= n) return all
  const start = (hour * n) % all.length
  return Array.from({ length: n }, (_, i) => all[(start + i) % all.length])
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY
  const n = Math.min(Math.max(Number(process.argv[2]) || 20, 1), MAX_RECHECK)
  if (!url || !key) { console.error('SUPABASE_URL·SUPABASE_ANON_KEY 필요'); process.exit(2) }
  const r = await fetch(openIdsUrl(url), { headers: { apikey: key, Authorization: `Bearer ${key}` } })
  if (!r.ok) { console.error(`공개 공고 조회 실패: HTTP ${r.status}`); process.exit(1) }
  const ids = pickRotating((await r.json()).map((x) => x.sid ?? ''), n)
  process.stdout.write(ids.join('\n') + (ids.length ? '\n' : ''))
}
