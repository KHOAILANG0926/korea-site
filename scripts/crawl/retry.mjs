// 위치 다시 찾기: 지도 검색 장애로 숨긴 수집 공고를 등록 입구(/api/ingest {retry})로 다시 찾게 한다. 한 번에 50건씩, 진척이 없으면(모두 또 장애) 멈춘다.
// 사용: INGEST_TOKEN=... node scripts/crawl/retry.mjs [최대 건수] [주소]
import { pathToFileURL } from 'node:url'

import { retryAll } from '../../supabase/functions/_shared/work24.js'
export { retryAll } from '../../supabase/functions/_shared/work24.js'

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const token = process.env.INGEST_TOKEN; const max = Math.min(Math.max(Number(process.argv[2]) || 1000, 1), 3000); const base = process.argv[3] ?? 'https://korea-site-psi.vercel.app'
  if (!token) { console.error('사용: INGEST_TOKEN=... node scripts/crawl/retry.mjs [최대 건수] [주소]'); process.exit(2) }
  const t = await retryAll(async (n) => {
    const r = await fetch(`${base}/api/ingest`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ retry: { limit: n } }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.retry) { console.error(`위치 다시 찾기 실패: HTTP ${r.status} ${j.error ?? ''}`); process.exit(1) }
    return j.retry
  }, max)
  console.log(`위치 다시 찾기: 대상 ${t.picked}건 → 찾음 ${t.located}건(공개 ${t.published}, 카카오 ${t.kakao}·Google ${t.google}·재사용 ${t.reused}), 못 찾음 ${t.not_found}건, 또 장애 ${t.still_failed}건${Object.keys(t.upstream).length ? ` ${JSON.stringify(t.upstream)}` : ''}`)
}
