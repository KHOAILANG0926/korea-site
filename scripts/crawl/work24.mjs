// 고용24 공고 수집기(수동 실행 — 정기 자동 수집 아님). 구인인증번호를 주면 공개 상세 화면을 읽어 등록 입구 항목(JSON 배열)으로 바꾼다.
// 원문 주소(URL)는 항목에 넣지 않는다(출처 이름 work24 + 구인인증번호만). 휴대폰·이메일은 고용24가 로그인 뒤에만 보여 주므로 읽지 않고, 공개된 채용 담당 전화만 쓴다.
// 사용: node scripts/crawl/work24.mjs K171112612140061 [...] > scripts/crawl/items/<이름>.json
//       node scripts/crawl/work24.mjs --list [--days 2] [--max-pages 200]   (신규 공고 번호: 등록일별 목록을 끝 쪽까지 → 한 줄에 번호 하나)
//       ... | node scripts/crawl/known.mjs [n] | node scripts/crawl/work24.mjs --read   (이미 등록한 번호는 건너뛰고 새 번호만 상세 → 항목. 보내기는 send.mjs가 따로)
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import { MAX_DAYS, MAX_PAGES, MAX_READ, GAP_MS, UA, sleep, listIds, listUrl, kstDays, readIds, detail, recheckItems } from '../../supabase/functions/_shared/work24.js'
export * from '../../supabase/functions/_shared/work24.js'

const num = (args, name, def, max) => { const i = args.indexOf(name); const v = i >= 0 ? Number(args[i + 1]) : def; return Number.isInteger(v) && v > 0 ? Math.min(v, max) : def }

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  const items = []
  if (args.includes('--list')) {
    // 신규 공고 번호: 등록일 하루씩(오늘부터 --days일) 목록을 빈 쪽이 나올 때까지 읽는다. 다른 정보제공처 글(KJ…·KEC…)은 뺀다.
    // 목록 한 쪽 실패는 그날만 멈추고 다음 날로(이미 모은 번호는 그대로) — 빠진 번호는 다음 실행이 다시 모은다.
    const days = num(args, '--days', 2, MAX_DAYS), maxPages = num(args, '--max-pages', MAX_PAGES, MAX_PAGES)
    const ids = new Set(), log = []
    for (const day of kstDays(days)) {
      let p = 1, got = 0, note = ''
      for (; p <= maxPages; p++) {
        const r = await fetch(listUrl(day, p), { headers: UA }).catch((e) => ({ ok: false, status: e.message }))
        if (!r.ok) { note = ` (${p}쪽 HTTP ${r.status} — 그날 멈춤)`; break }
        const html = await r.text(); await sleep(GAP_MS)
        const found = listIds(html); const all = (String(html).match(/wantedAuthNo=K/g) ?? []).length
        if (!all) break // 빈 쪽 = 그날 끝
        for (const id of found) if (!ids.has(id)) { ids.add(id); got++ }
      }
      if (p > maxPages) note ||= ` (쪽 상한 ${maxPages} 도달)`
      log.push(`${day}: ${p - 1}쪽·번호 ${got}건${note}`)
    }
    console.error(`목록: ${log.join(' / ')} → 번호 ${ids.size}건`)
    process.stdout.write([...ids].join('\n') + (ids.size ? '\n' : ''))
    process.exit(0)
  } else if (args.includes('--read')) {
    // 새 번호 상세 읽기(표준입력, 한 줄에 하나): 한 건 실패는 기록만 하고 다음 건으로(전체를 멈추지 않음). 그사이 없어진 공고는 건너뜀(아직 등록 안 한 글이라 마감할 것이 없음).
    const ids = readIds(process.stdin.isTTY ? '' : readFileSync(0, 'utf8')).slice(0, MAX_READ)
    const fail = []; let gone = 0
    for (const id of ids) { const d = await detail(id).catch((e) => ({ error: e.message })); if (d.it) items.push(d.it); else if (d.gone) gone++; else fail.push(`${id}: ${d.error}`); await sleep(GAP_MS) }
    console.error(`상세: 번호 ${ids.length}건 → 항목 ${items.length}건, 그사이 없어짐 ${gone}건, 읽기 실패 ${fail.length}건${fail.length ? `\n${fail.slice(0, 20).join('\n')}` : ''}`)
  } else if (args.includes('--recheck')) {
    // 이미 공개 중인 공고 다시 확인: 번호를 인자나 표준입력(한 줄에 하나)으로 받는다. 상세 한 건 실패는 기록만(마감으로 보지 않음).
    const given = readIds(args.join(' '))
    const ids = (given.length ? given : readIds(process.stdin.isTTY ? '' : readFileSync(0, 'utf8'))).slice(0, MAX_READ)
    const results = [], fail = []
    for (const id of ids) { const d = await detail(id).catch((e) => ({ error: e.message })); if (d.gone || d.it) results.push({ id, ...d }); else fail.push(`${id}: ${d.error}`); await sleep(GAP_MS) }
    const out = recheckItems(results)
    if (out.abort) { console.error(`다시 확인: ${out.abort}`); process.exit(1) }
    items.push(...out.items)
    console.error(`다시 확인: ${ids.length}건 → 그대로 읽힘 ${results.filter((x) => x.it).length}건, 출처에서 없어짐 ${results.filter((x) => x.gone).length}건, 읽기 실패 ${fail.length}건${fail.length ? `\n${fail.slice(0, 20).join('\n')}` : ''}`)
  } else {
    const ids = args.filter((x) => /^K[A-Z0-9]{10,20}$/.test(x))
    if (!ids.length) { console.error('사용: node scripts/crawl/work24.mjs <구인인증번호> ... | --list [--days N] [--max-pages N] | --read(표준입력) | --recheck [번호 ...](없으면 표준입력)'); process.exit(2) }
    for (const id of ids) { const d = await detail(id); if (!d.it) { console.error(`${id}: ${d.error}`); process.exit(1) } items.push(d.it) }
  }
  process.stdout.write(JSON.stringify(items, null, 2) + '\n')
}
