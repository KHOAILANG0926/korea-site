// 위치 다시 찾기: 지도 검색 장애로 숨긴 수집 공고를 등록 입구(/api/ingest {retry})로 다시 찾게 한다. 한 번에 50건씩, 진척이 없으면(모두 또 장애) 멈춘다.
// 사용: INGEST_TOKEN=... node scripts/crawl/retry.mjs [최대 건수] [주소]
import { pathToFileURL } from 'node:url'

/** call(n) → 입구 응답의 retry 결과. 진척(찾음·못 찾음 확정)이 없거나 고를 것이 없으면 멈춘다. */
export async function retryAll(call, max = 1000) {
  const t = { picked: 0, located: 0, published: 0, not_found: 0, still_failed: 0, kakao: 0, google: 0, reused: 0, upstream: {} }
  while (t.picked < max) {
    const r = await call(Math.min(50, max - t.picked))
    for (const k of Object.keys(t)) if (k !== 'upstream') t[k] += r[k] ?? 0
    for (const [k, v] of Object.entries(r.upstream ?? {})) t.upstream[k] = (t.upstream[k] ?? 0) + v
    if (!r.picked || !(r.located + r.not_found)) break
  }
  return t
}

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
