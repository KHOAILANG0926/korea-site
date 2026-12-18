// 다시 확인할 공개 공고 번호(고용24): 우리 사이트에 지금 공개 중인 고용24 공고의 출처 번호를 공개 열쇠로 읽는다(이용자 화면과 같은 공개 조회 — 숨김·마감 공고는 보이지 않음).
// 공개 중인 번호를 1,000건씩 끝까지 읽고(대량 수집 — 공개 공고가 1,000건을 넘어도 전부), 한 번에 n건만 실행 시각에 따라 돌아가며 고른다(매번 같은 공고만 다시 보지 않게). 쓰기 권한 없음.
// 사용: SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/crawl/open-ids.mjs [n]  → 한 줄에 번호 하나
import { pathToFileURL } from 'node:url'

import { openIdsUrl, pickRotating, MAX_RECHECK, PAGE, MAX_OPEN } from '../../supabase/functions/_shared/work24.js'
export { openIdsUrl, pickRotating, MAX_RECHECK, PAGE, MAX_OPEN } from '../../supabase/functions/_shared/work24.js'

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY
  const n = Math.min(Math.max(Number(process.argv[2]) || 20, 1), MAX_RECHECK)
  if (!url || !key) { console.error('SUPABASE_URL·SUPABASE_ANON_KEY 필요'); process.exit(2) }
  const all = []
  for (let off = 0; off < MAX_OPEN; off += PAGE) {
    const r = await fetch(`${openIdsUrl(url)}&offset=${off}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
    if (!r.ok) { console.error(`공개 공고 조회 실패: HTTP ${r.status}`); process.exit(1) }
    const got = await r.json(); all.push(...got.map((x) => x.sid ?? ''))
    if (got.length < PAGE) break
  }
  const ids = pickRotating(all, n)
  console.error(`공개 중인 고용24 공고 ${all.length}건 중 ${ids.length}건 다시 확인`)
  process.stdout.write(ids.join('\n') + (ids.length ? '\n' : ''))
}
