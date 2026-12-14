// 수집기가 만든 항목(JSON 배열 또는 한 줄에 하나인 JSONL)을 등록 입구로 보낸다. 파일을 남기지 않도록 표준입력(파이프)을 권장한다.
// 사용: 수집기 | INGEST_TOKEN=... node scripts/crawl/send.mjs [주소]   또는   INGEST_TOKEN=... node scripts/crawl/send.mjs 파일경로 [주소]
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2); const file = args[0] && !args[0].startsWith('http') ? args.shift() : null; const base = args[0] ?? 'https://korea-site-psi.vercel.app'
const token = process.env.INGEST_TOKEN
if (!token || (!file && process.stdin.isTTY)) { console.error('사용: 수집기 | INGEST_TOKEN=... node scripts/crawl/send.mjs [주소]'); process.exit(2) }
const raw = readFileSync(file ?? 0, 'utf8').trim()
const items = raw.startsWith('[') ? JSON.parse(raw) : raw.split('\n').filter(Boolean).map((l) => JSON.parse(l))
const total = { received: 0, inserted: 0, published: 0, hidden: 0, closed: 0, changed: 0, searched: 0, reused: 0, kakao: 0, google: 0, skipped: {}, reasons: {}, upstream: {} }
for (let i = 0; i < items.length; i += 50) {
  const r = await fetch(`${base}/api/ingest`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ items: items.slice(i, i + 50) }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) { console.error(`묶음 ${i / 50 + 1} 실패: HTTP ${r.status} ${j.error ?? ''}`); process.exit(1) }
  total.received += j.received; total.inserted += j.inserted; total.published += j.published ?? 0; total.hidden += j.hidden ?? 0; total.closed += j.closed ?? 0; total.changed += j.changed ?? 0; total.searched += j.located?.searched ?? 0; total.reused += j.located?.reused ?? 0; total.kakao += j.located?.kakao ?? 0; total.google += j.located?.google ?? 0
  for (const [k, v] of Object.entries(j.skipped ?? {})) total.skipped[k] = (total.skipped[k] ?? 0) + v
  for (const [k, v] of Object.entries(j.located?.upstream ?? {})) total.upstream[k] = (total.upstream[k] ?? 0) + v
  for (const [k, v] of Object.entries(j.hidden_reasons ?? {})) total.reasons[k] = (total.reasons[k] ?? 0) + v
}
console.log(`받음 ${total.received}건 → 등록 ${total.inserted}건(공개 ${total.published}·숨김 ${total.hidden}${total.hidden ? ` 이유 ${JSON.stringify(total.reasons)}` : ''}), 출처 마감 ${total.closed}건, 원문 바뀜 ${total.changed}건, 위치 검색 ${total.searched}건(카카오 ${total.kakao}·Google ${total.google})·재사용 ${total.reused}건${Object.keys(total.upstream).length ? `, 지도 검색 장애 응답 ${JSON.stringify(total.upstream)}` : ''}, 제외 ${JSON.stringify(total.skipped)}`)
