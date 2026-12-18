// 고용24 정기 수집(Supabase에서 실행 — 대표 2026-12-18 「GitHub Actions 운영 작업을 기존 서비스 제공량 안으로」).
// pg_cron이 정해진 시각에 함수(work24-tick)를 부르고, 함수가 이 파일의 runTask를 한 번 실행한다. 한 번 실행은 짧게(기본 120초) 끝나고 다음 예약이 이어받는다.
// 읽기·판단은 수동 수집기와 같은 코드(_shared/work24.js), 등록·중복·마감·신뢰도·위치 판단은 지금 등록 입구(/api/ingest) 한 곳 그대로 쓴다(여기서 다시 만들지 않음).
// Node(시험)·Deno(Supabase) 둘 다에서 돈다 — 표준 fetch만 쓰고, 바깥 의존(DB·등록 입구·시계·대기)은 인자로 받는다.
import { GAP_MS, UA, detail, kstDays, listIds, listUrl, openIdsUrl, pickRotating, recheckItems, retryAll, unknownIds, PAGE, MAX_OPEN } from './work24.js'

export const TASKS = ['work24_discover', 'work24_recheck']
const SEND_BATCH = 50 // 등록 입구 한 번 상한(api/ingest.js MAX_ITEMS)과 같음
const MAX_TRIES = 3 // 같은 번호 상세 읽기·등록이 3번 실패하면 failed로 남기고 더 시도하지 않음(지우지 않음)

/** 등록 입구(/api/ingest) 호출 — 번호 확인·등록·위치 다시 찾기. 실패는 예외(호출한 쪽이 상태를 바꾸지 않게). */
export function ingestClient(base, token, f = fetch) {
  const post = async (body) => {
    const r = await f(`${String(base).replace(/\/+$/, '')}/api/ingest`, { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(`등록 입구 HTTP ${r.status} ${j.error ?? ''}`.trim())
    return j
  }
  return {
    check: async (ids) => { const j = await post({ check: { source: 'work24', ids } }); if (!Array.isArray(j.known)) throw new Error('등록 입구 번호 확인 응답 모양이 다름'); return j.known },
    send: async (items) => {
      const t = { received: 0, inserted: 0, published: 0, hidden: 0, closed: 0, changed: 0 }
      for (let i = 0; i < items.length; i += SEND_BATCH) { const j = await post({ items: items.slice(i, i + SEND_BATCH) }); for (const k of Object.keys(t)) t[k] += Number(j[k] ?? 0) }
      return t
    },
    retry: async (n) => { const j = await post({ retry: { limit: n } }); if (!j.retry) throw new Error('등록 입구 위치 다시 찾기 응답 모양이 다름'); return j.retry },
  }
}

/** Supabase REST 저장소(서비스 열쇠 — 함수 안에서만, 바깥으로 내보내지 않음). 공개 공고 번호는 공개 열쇠로 읽는다(이용자 화면과 같은 공개 조회). */
export function restStore(url, serviceKey, anonKey, f = fetch) {
  const base = String(url).replace(/\/+$/, '')
  const H = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'content-type': 'application/json' }
  const call = async (path, init = {}) => {
    const r = await f(`${base}${path}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } })
    const text = await r.text()
    if (!r.ok) throw new Error(`DB ${init.method ?? 'GET'} ${path.split('?')[0]} HTTP ${r.status} ${text.slice(0, 200)}`)
    return text ? JSON.parse(text) : null
  }
  const rpc = (name, args) => call(`/rest/v1/rpc/${name}`, { method: 'POST', body: JSON.stringify(args) })
  const inList = (ids) => `(${ids.map((x) => `"${x}"`).join(',')})`
  return {
    keyOk: async (key) => (await rpc('collector_key_ok', { p_key: key })) === true,
    claim: async (task, secs) => { const r = await rpc('collector_claim', { p_task: task, p_secs: secs }); const row = Array.isArray(r) ? r[0] : r; return row && row.task ? row : null },
    finish: (task, started, result, day) => rpc('collector_finish', { p_task: task, p_started: started, p_result: result, p_day_kst: day?.day_kst ?? null, p_day_count: day?.day_count ?? null }),
    enqueue: async (ids) => {
      if (!ids.length) return 0
      const rows = await call('/rest/v1/collector_queue?on_conflict=source,source_id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(ids.map((id) => ({ source: 'work24', source_id: id }))) })
      return Array.isArray(rows) ? rows.length : 0
    },
    pending: async (n) => (await call(`/rest/v1/collector_queue?select=source_id&source=eq.work24&status=eq.pending&order=added_at.asc,source_id.asc&limit=${n}`)).map((x) => x.source_id),
    mark: async (ids, status) => { if (ids.length) await call(`/rest/v1/collector_queue?source=eq.work24&source_id=in.${inList(ids)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status, updated_at: new Date().toISOString() }) }) },
    fail: async (ids) => { if (ids.length) await rpc('collector_fail', { p_ids: ids, p_max: MAX_TRIES }) },
    openIds: async () => {
      const all = []
      for (let off = 0; off < MAX_OPEN; off += PAGE) {
        const r = await f(`${openIdsUrl(base)}&offset=${off}`, { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } })
        if (!r.ok) throw new Error(`공개 공고 조회 HTTP ${r.status}`)
        const got = await r.json(); all.push(...got.map((x) => x.sid ?? ''))
        if (got.length < PAGE) break
      }
      return all
    },
  }
}

/**
 * 신규 공고: ① 오늘(없으면 어제) 등록일 목록의 최신 쪽부터 읽어 아직 등록·대기하지 않은 번호를 하루 상한(daily_cap)까지 대기열에 넣는다.
 * 한 쪽에서 새로 넣은 번호가 없으면 그 뒤 쪽은 이미 본 것이므로 멈춘다(최신 등록순). ② 대기열의 오래된 번호부터 per_run건 상세를 읽어 등록 입구로 보낸다.
 * 요청 간격 1.5초는 수동 수집기와 같다(출처 부담). 남은 시간이 모자라면 다음 실행으로 넘긴다.
 */
export async function discover(state, d) {
  const left = () => d.budgetMs - (d.now() - d.t0)
  const today = kstDays(1, d.now())[0]
  let dayCount = state.day_kst === today ? state.day_count : 0
  const log = { pages: 0, listed: 0, known: 0, queued: 0, read: 0, items: 0, gone: 0, failed: 0, sent: null }
  let want = Math.max(0, state.daily_cap - dayCount)
  outer: for (const day of kstDays(2, d.now())) {
    for (let p = 1; p <= state.list_pages && want > 0; p++) {
      if (left() < 60000) break outer
      const r = await d.fetch(listUrl(day, p), { headers: UA }).catch((e) => ({ ok: false, status: e.message }))
      await d.sleep(GAP_MS)
      if (!r.ok) { log.list_error = `${day} ${p}쪽 HTTP ${r.status}`; break outer }
      const html = await r.text(); log.pages++
      if (!(String(html).match(/wantedAuthNo=K/g) ?? []).length) break // 그날 목록 끝
      const ids = listIds(html); log.listed += ids.length
      const { ids: fresh, known } = await unknownIds(ids, d.ingest.check, want)
      log.known += known
      const added = await d.store.enqueue(fresh)
      log.queued += added; want -= added; dayCount += added
      if (!added) break // 이 쪽에 새 번호가 없음 → 더 오래된 쪽도 이미 봄
    }
    if (log.queued || state.day_kst === today) break // 오늘 것을 넣었거나 오늘 이미 돌았으면 어제 목록은 보지 않음(자정 직후 첫 실행만 어제 마지막 등록분을 본다)
  }
  const ids = await d.store.pending(state.per_run)
  const items = [], sentIds = [], gone = [], failed = []
  for (const id of ids) {
    if (left() < 30000) break
    const r = await detail(id, d.fetch).catch((e) => ({ error: e.message })); log.read++
    if (r.it) { items.push(r.it); sentIds.push(id) } else if (r.gone) gone.push(id); else failed.push(id)
    await d.sleep(GAP_MS)
  }
  if (items.length) {
    try { log.sent = await d.ingest.send(items); await d.store.mark(sentIds, 'sent') } catch (e) { log.send_error = e.message; failed.push(...sentIds) }
  }
  await d.store.mark(gone, 'gone'); await d.store.fail(failed)
  Object.assign(log, { items: items.length, gone: gone.length, failed: failed.length })
  return { log, day: { day_kst: today, day_count: dayCount } }
}

/**
 * 공개 중인 고용24 공고 다시 확인(마감·마감일 변경·원문 변경): 공개 공고를 시간마다 돌아가며 per_run건 다시 읽어 등록 입구로 보낸다.
 * 절반 넘게 '없어짐'이면 출처 장애로 보고 마감하지 않는다(recheckItems). 이어서 지도 검색 장애로 숨긴 공고의 위치를 다시 찾는다(retry_max건까지).
 */
export async function recheck(state, d) {
  const left = () => d.budgetMs - (d.now() - d.t0)
  const log = { open: 0, read: 0, alive: 0, gone: 0, failed: 0, sent: null, retry: null }
  const all = await d.store.openIds(); log.open = all.length
  const ids = pickRotating(all, state.per_run, Math.floor(d.now() / 36e5))
  const results = []
  for (const id of ids) {
    if (left() < 30000) break
    const r = await detail(id, d.fetch).catch((e) => ({ error: e.message })); log.read++
    if (r.gone || r.it) results.push({ id, ...r }); else log.failed++
    await d.sleep(GAP_MS)
  }
  log.alive = results.filter((x) => x.it).length; log.gone = results.filter((x) => x.gone).length
  const out = recheckItems(results)
  if (out.abort) log.abort = out.abort
  else if (out.items.length) log.sent = await d.ingest.send(out.items)
  if (state.retry_max > 0 && left() > 30000) log.retry = await retryAll(d.ingest.retry, state.retry_max)
  return { log }
}

/** 한 번 실행: 차례 잡기(겹쳐 돌지 않음·꺼져 있으면 안 함) → 실행 → 결과 기록. 실패해도 기록은 남기고 차례를 푼다. */
export async function runTask(task, d) {
  if (!TASKS.includes(task)) throw new Error(`모르는 작업: ${task}`)
  const started = new Date(d.now()).toISOString()
  const state = await d.store.claim(task, Math.ceil(d.budgetMs / 1000) + 180)
  if (!state) return { skipped: '꺼져 있거나 이미 실행 중' }
  const t0 = d.now()
  try {
    const { log, day } = await (task === 'work24_discover' ? discover : recheck)(state, { ...d, t0 })
    log.ms = d.now() - t0
    await d.store.finish(task, started, log, day)
    return log
  } catch (e) {
    const log = { error: String(e?.message ?? e).slice(0, 500), ms: d.now() - t0 }
    await d.store.finish(task, started, log, null).catch(() => {})
    return log
  }
}
