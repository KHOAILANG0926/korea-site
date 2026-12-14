// 이미 등록한 공고 건너뛰기: 수집기가 모은 번호(표준입력, 한 줄에 하나) 중 우리 DB에 아직 없는 번호만 앞에서부터 n건 내보낸다.
// 등록 입구(/api/ingest)의 '번호 확인'으로 묻는다(숨김·마감 공고도 등록된 것으로 봄 — 상세를 다시 읽지 않음). 입구는 번호가 있는지만 답한다.
// 사용: ... | INGEST_TOKEN=... node scripts/crawl/known.mjs [n] [주소]  → 한 줄에 새 번호 하나
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const CHECK_BATCH = 200 // 입구 한 번에 묻는 번호 수(입구 상한과 같음)

/** 번호 목록 → 이미 등록된 번호를 뺀 목록(순서 유지). ask(묶음) → 그 묶음 중 등록된 번호 배열 */
export async function unknownIds(ids, ask, n = Infinity) {
  const out = []; let known = 0
  for (let i = 0; i < ids.length && out.length < n; i += CHECK_BATCH) {
    const part = ids.slice(i, i + CHECK_BATCH); const have = new Set(await ask(part)); known += have.size
    for (const id of part) if (!have.has(id) && out.length < n) out.push(id)
  }
  return { ids: out, known }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const token = process.env.INGEST_TOKEN; const n = Number(process.argv[2]) || Infinity; const base = process.argv[3] ?? 'https://korea-site-psi.vercel.app'
  if (!token || process.stdin.isTTY) { console.error('사용: ... | INGEST_TOKEN=... node scripts/crawl/known.mjs [n] [주소]'); process.exit(2) }
  const ids = [...new Set(readFileSync(0, 'utf8').split(/\s+/).filter((x) => /^K[A-Z0-9]{10,20}$/.test(x)))]
  const ask = async (part) => {
    const r = await fetch(`${base}/api/ingest`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ check: { source: 'work24', ids: part } }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !Array.isArray(j.known)) { console.error(`번호 확인 실패: HTTP ${r.status} ${j.error ?? ''}`); process.exit(1) } // 확인 못 하면 멈춤(전부 다시 읽지 않음)
    return j.known
  }
  const { ids: fresh, known } = await unknownIds(ids, ask, n)
  console.error(`번호 확인: 목록 ${ids.length}건 → 이미 등록 ${known}건 건너뜀, 이번에 읽을 새 번호 ${fresh.length}건${Number.isFinite(n) ? `(상한 ${n})` : ''}`)
  process.stdout.write(fresh.join('\n') + (fresh.length ? '\n' : ''))
}
