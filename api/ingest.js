// 수집 데이터 등록 입구(서버 함수). 수집기(노트북·Actions)가 POST로 보낸다. 모든 수집 경로가 이 입구 하나만 쓴다.
// 서버 환경변수(Vercel): INGEST_TOKEN(수집 전용 열쇠), INGEST_OWNER_ID(등록자로 쓸 관리자 프로필 id), SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL.
// 들어온 글은 판독(회사·주소·급여) 후 주소가 좌표로 확인된 글만 공개하고 나머지는 숨김(hidden)+이유(attrs.review)로 등록한다(관리자 화면에서 복구=공개). 하나라도 없으면 503. 열쇠는 '등록'과 '번호 확인'(보낸 출처 번호 중 이미 등록된 번호만 답함 — 다른 칸은 주지 않음)만 가능(그 밖의 읽기·삭제 경로 없음), 막고 싶으면 INGEST_TOKEN만 바꾸면 된다.
import { timingSafeEqual } from 'node:crypto'
import { planBatch, sourceKey } from './_lib/ingest.js'
import { findCoords } from './_lib/geocode.js'
import { siteKey } from './_lib/siteKey.js'
import { sourceDef } from './_lib/sources.js'
import { assessTrust } from './_lib/trust.js'
import { senderSource } from './_lib/senderToken.js'
import { hasLot } from './_lib/read.js'
import { locateJob } from './_lib/place.js'
import { storePhotos } from './_lib/used.js'
import { isStale } from './_lib/stale.js'

const JOB_ONLY_SUSPECT = new Set(['suspect_adult', 'suspect_unreported', 'suspect_proxy']) // 일자리에만 뜻이 있는 의심(중고 '안마기 máy massage'를 숨기지 않게)
const MAX_ITEMS = 50, MAX_CHECK = 200
const same = (a, b) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const token = process.env.INGEST_TOKEN; const owner = process.env.INGEST_OWNER_ID
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY; const url = process.env.VITE_SUPABASE_URL
  if (!token || !owner || !key || !url) return res.status(503).json({ error: 'unavailable' })
  const given = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? ''
  const only = given && !same(given, token) ? await senderSource(given) : '' // 수집 열쇠가 아니면 GitHub 신분증(정해진 워크플로)만 — 그 출처의 일자리·중고·방 등록·같은 글 다시 보내기(칸 갱신)·마감만 된다
  if (!given || (!same(given, token) && !only)) return res.status(401).json({ error: 'unauthorized' })
  if (only && (req.body?.retry !== undefined || req.body?.check !== undefined || (Array.isArray(req.body?.items) && req.body.items.some((x) => x?.source !== only || (x?.status !== undefined && x.status !== 'closed') || !['job', 'used', 'room'].includes(x?.kind ?? 'job'))))) return res.status(403).json({ error: 'forbidden' })
  const H = { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' }
  // 찾는 순서(대표 2026-12-14 "우리 주소 데이터베이스를 따로 관리"): ① 같은 묶음의 같은 사업장은 한 번만 ② 우리 주소 DB(address_points) ③ 카카오 주소 검색 ④ Google 장소 검색.
  // ③·④에서 찾은 좌표는 우리 주소 DB에 쌓아 다음부터 검색하지 않는다(기한 없이 재사용 — 베트남 JOBI 데이터 축적·재사용 원칙과 같음, 대표 2026-11-27).
  // 같은 사업장 = 같은 도로명주소 건물(시·도+시·군·구+도로명+건물번호, siteKey — 동·호수·층·괄호·회사 이름 차이는 같은 건물). 도로명주소 모양이 아니면 주소 글자가 완전히 같을 때만('@'+주소).
  // 비슷한 주소·다른 건물은 합치지 않는다(대략 위치로 대신하지 않음).
  const keys = { kakaoKey: process.env.KAKAO_REST_KEY, googleKey: process.env.GOOGLE_PLACES_API_KEY }
  const memo = new Map()
  const stored = async (k) => {
    const q = await fetch(`${url}/rest/v1/address_points?select=lat,lng,source&key=eq.${encodeURIComponent(k)}&limit=1`, { headers: H }).catch(() => null)
    const j = q?.ok ? await q.json().catch(() => []) : []
    return Array.isArray(j) && j[0] && j[0].lat != null ? { lat: j[0].lat, lng: j[0].lng, by: j[0].source, from: 'db' } : null
  }
  // 최초 출처(kakao·google)와 찾은 시각·이력을 함께 남긴다(대표 2026-12-14: 출처·확인 이력 보존). 같은 열쇠가 이미 있으면 덮어쓰지 않는다.
  const save = (k, address, g) => { const at = new Date().toISOString(); return fetch(`${url}/rest/v1/address_points?on_conflict=key`, { method: 'POST', headers: { ...H, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ key: k, lat: g.lat, lng: g.lng, source: g.by, found_at: at, history: [{ event: 'found', by: g.by, at, via: 'ingest' }], address }) }).catch(() => null) }
  const locate = async (address, key) => {
    const m = key ?? `@${address}`
    if (!memo.has(m)) memo.set(m, (async () => {
      const hit = (key ? await stored(key) : null) ?? await stored(`@${address}`)
      if (hit) return hit
      const g = await findCoords(address, keys)
      if (!g.error) await save(m, address, g)
      return { ...g, from: 'search' }
    })())
    return memo.get(m)
  }
  // 위치 다시 찾기(대표 2026-12-14 단계 수집 검증 — 2단계에서 지도 검색 장애로 262건이 숨김): 지도 검색 장애(location_upstream_failed)로 숨긴 등록자 글만 다시 찾는다.
  // 찾으면 좌표를 넣고 그 이유만 지운다(다른 숨김 이유가 남으면 계속 숨김), 못 찾음이면 이유를 location_not_found로 바꾼다, 또 장애면 그대로 둔다.
  // 좌표가 이미 있거나 이 이유가 없는 글(관리자가 숨긴 글 등)은 고르지 않는다. 이미 다시 찾을 대상이 없으면 아무것도 하지 않는다.
  const retry = req.body?.retry
  if (retry !== undefined) {
    const n = Math.min(Math.max(Number(retry?.limit) || 50, 1), MAX_ITEMS)
    const q = await fetch(`${url}/rest/v1/listings?select=id,address,attrs,description,expires_at,updated_at&owner_id=eq.${encodeURIComponent(owner)}&hidden=is.true&lat=is.null&attrs-%3Ereview=cs.${encodeURIComponent('["location_upstream_failed"]')}&order=created_at.asc&limit=${n}`, { headers: H }).catch(() => null)
    if (!q?.ok) return res.status(502).json({ error: 'lookup_failed' })
    const list = await q.json().catch(() => null)
    if (!Array.isArray(list)) return res.status(502).json({ error: 'lookup_failed' })
    const out = { picked: list.length, located: 0, published: 0, not_found: 0, still_failed: 0, kakao: 0, google: 0, reused: 0, upstream: {} }
    // 좌표를 찾으면 신뢰도도 등록 때와 같은 함수로 다시 계산한다(위치 확인 신호·공공 출처 high — 등록 때는 위치 없음으로 계산됨)
    const retrust = (x) => { const a = x.attrs ?? {}; const t = assessTrust({ source: sourceDef(a.source), company: a.extracted?.company, located: true, contact: a.extracted?.contact, text: x.description, deadline: !!x.expires_at }); return { level: t.level, signals: t.signals, ...(t.biz_number ? { biz_number: t.biz_number } : {}) } }
    for (const x of list) {
      if (x.attrs?.trashed) continue // 직원·관리자가 휴지통에 넣은 글은 다시 찾지 않는다(되살리기 전까지 숨김 그대로)
      const key = x.attrs?.site_key ?? null; const first = !memo.has(key ?? `@${x.address}`)
      const g = x.address ? await locate(x.address, key) : { error: 'not_found' }
      if (g.error === 'upstream_failed' || g.error === 'unavailable') { out.still_failed++; if (g.status) out.upstream[g.status] = (out.upstream[g.status] ?? 0) + 1; continue }
      const review = (x.attrs?.review ?? []).filter((w) => w !== 'location_upstream_failed')
      const patch = g.error
        ? { attrs: { ...x.attrs, review: [...review, 'location_not_found'] } }
        : { lat: g.lat, lng: g.lng, hidden: review.length > 0, attrs: { ...x.attrs, review, geo: first && g.from === 'search' ? 'search' : 'reused', geo_src: g.by, trust: retrust(x) } }
      const p = await fetch(`${url}/rest/v1/listings?id=eq.${x.id}&owner_id=eq.${encodeURIComponent(owner)}&hidden=is.true&lat=is.null&updated_at=eq.${encodeURIComponent(x.updated_at)}`, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify(patch) }).catch(() => null)
      // 읽은 뒤 직원·관리자가 먼저 고쳤으면(updated_at 이 바뀜) 덮어쓰지 않고 건너뛴다(다음 다시 찾기 때 새 값으로)
      const done = p?.ok ? await p.json().catch(() => null) : null
      if (!Array.isArray(done) || done.length === 0) { out.still_failed++; continue }
      if (g.error) { out.not_found++; continue }
      out.located++; if (!patch.hidden) out.published++
      if (first && g.from === 'search') { if (g.by === 'kakao') out.kakao++; if (g.by === 'google') out.google++ } else out.reused++
    }
    return res.status(200).json({ retry: out })
  }
  // 번호 확인(대량 수집, 대표 2026-12-14 「이미 수집한 공고는 건너뛰고 다음 공고를 탐색」): 수집기가 상세를 읽기 전에 이미 등록한 번호를 거른다.
  // 같은 출처 열쇠(source_key)로만 찾고(숨김·마감 포함), 받은 번호 중 등록된 번호만 돌려준다.
  const check = req.body?.check
  if (check !== undefined) {
    const src = String(check?.source ?? ''); const ids = Array.isArray(check?.ids) ? [...new Set(check.ids.map(String))] : []
    if (!sourceDef(src) || !ids.length || ids.length > MAX_CHECK || ids.some((x) => !/^[A-Za-z0-9_-]{1,40}$/.test(x))) return res.status(400).json({ error: 'bad_request', max: MAX_CHECK })
    const byKey = new Map(ids.map((id) => [sourceKey(src, id), id]))
    const q = await fetch(`${url}/rest/v1/listings?select=k:attrs-%3E%3Esource_key&attrs-%3E%3Esource_key=in.(${[...byKey.keys()].join(',')})`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }).catch(() => null)
    if (!q?.ok) return res.status(502).json({ error: 'lookup_failed' })
    const got = await q.json().catch(() => null)
    if (!Array.isArray(got)) return res.status(502).json({ error: 'lookup_failed' })
    return res.status(200).json({ known: [...new Set(got.map((x) => byKey.get(x.k)).filter(Boolean))] })
  }
  const items = req.body?.items
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) return res.status(400).json({ error: 'bad_request', max: MAX_ITEMS })

  const { rows, photos, skipped, closed } = planBatch(items)
  // 이미 등록된 글(같은 출처·같은 글)은 다시 넣지 않는다.
  // 같은 글(출처+글 번호)과, 다른 출처의 같은 글(연락처+제목 내용 열쇠)을 함께 찾는다.
  const found = new Map() // 이미 있는 글의 열쇠 → attrs(원문 지문 비교용)
  const look = async (field, vals) => {
    if (!vals.length) return new Set()
    const q = await fetch(`${url}/rest/v1/listings?select=attrs&attrs-%3E%3E${field}=in.(${vals.join(',')})`, { headers: H }).catch(() => null)
    if (!q?.ok) return null
    const got = await q.json(); if (field === 'source_key') got.forEach((x) => found.set(x.attrs?.source_key, x.attrs))
    return new Set(got.map((x) => x.attrs?.[field]))
  }
  const haveKey = await look('source_key', rows.map((r) => r.attrs.source_key))
  const haveContent = await look('content_key', rows.map((r) => r.attrs.content_key).filter(Boolean))
  if (!haveKey || !haveContent) return res.status(502).json({ error: 'lookup_failed' })
  const fresh = rows.filter((r) => !haveKey.has(r.attrs.source_key) && !(r.attrs.content_key && haveContent.has(r.attrs.content_key)))
  if (rows.length - fresh.length) skipped.already_registered = rows.length - fresh.length
  // 다시 수집된 글의 원문이 처음 등록 때와 달라졌는지 센다(자동으로 덮어쓰지 않음 — 관리자 확인용 건수)
  const changed = rows.filter((r) => found.get(r.attrs.source_key)?.raw_hash && found.get(r.attrs.source_key).raw_hash !== r.attrs.raw_hash).length
  // 출처에서 마감·삭제된 글: 이 열쇠의 등록자 글 중 아직 마감 전인 것을 지금 마감한다(지우지 않음 — 마감 뒤에는 DB 공개 규칙이 목록에서 뺀다).
  let closedNow = 0
  for (const k of closed) {
    const now = new Date().toISOString()
    const p = await fetch(`${url}/rest/v1/listings?attrs-%3E%3Esource_key=eq.${k}&owner_id=eq.${encodeURIComponent(owner)}&or=${encodeURIComponent(`(expires_at.is.null,expires_at.gt.${now})`)}`, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ expires_at: now, always_open: false }) }).catch(() => null)
    if (p?.ok) closedNow += ((await p.json().catch(() => [])) ?? []).length
  }
  // 마감일 반영: 같은 출처·같은 글이 다시 수집되면 원문에 적힌 마감일을 따른다(원문 마감일이 바뀌었거나 새로 적혔을 때만 고침).
  // 원문에 마감일도 상시 문구도 없으면 아무것도 만들지 않는다(마감일 미기재, 대표 2026-12-13). 이 열쇠의 등록자(INGEST_OWNER_ID) 글만, 칸은 expires_at·always_open. 실패해도 등록은 계속한다.
  let renewed = 0
  for (const r of rows.filter((x) => haveKey.has(x.attrs.source_key) && (x.expires_at || x.always_open))) {
    // 원문 마감일 → 그 날짜(상시 표시는 끔), 원문이 상시라고 하면 → 상시(마감일이 없는 줄만, 업체·원문이 정한 날짜를 지우지 않음)
    const where = r.expires_at ? `or=${encodeURIComponent(`(expires_at.is.null,expires_at.neq.${r.expires_at})`)}` : 'expires_at=is.null&always_open=is.false'
    const body = r.expires_at ? { expires_at: r.expires_at, always_open: false } : { always_open: true }
    const p = await fetch(`${url}/rest/v1/listings?attrs-%3E%3Esource_key=eq.${r.attrs.source_key}&owner_id=eq.${encodeURIComponent(owner)}&${where}`, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify(body) }).catch(() => null)
    if (p?.ok) renewed += ((await p.json().catch(() => [])) ?? []).length
  }
  // 커뮤니티 일자리 위치(place.js): 번지 → 가게 이름 → 역 근처. 지금 확인 못 한 글(열쇠 없음·검색 장애)은 pending으로 알려 수집기가 다음 실행에 다시 보낸다.
  const cache = { get: stored, set: (k, address, g) => save(k, address, g) }
  const pending = []
  const upstream = {} // 지도 검색 장애 이유별 건수(예: google:429, kakao:401, 열쇠 없음은 unavailable) — 보류된 글의 원인을 수집 기록에서 바로 보게
  const failed = (g) => { const k = g.status ?? g.error; upstream[k] = (upstream[k] ?? 0) + 1 }
  const placeJob = async (r) => {
    const lot = hasLot(r.address); const f = r.attrs.facts ?? (r.kind === 'room' ? r.attrs : null)
    const g = await locateJob({ address: r.address, lot, station: f?.station, shop: f?.shop, sido: r.city }, { locate: (a) => locate(a, siteKey(a)), key: keys.kakaoKey, cache })
    if (g.error) { if (g.error !== 'not_found' && f) { pending.push(r.attrs.source_id); failed(g) } return }
    const { lat, lng, by, near, found_address } = g
    r.lat = lat; r.lng = lng; Object.assign(r.attrs, { geo: g.from === 'db' ? 'reused' : 'search', geo_src: by }, near ? { near } : {}, found_address ? { found_address } : {})
  }
  // 이미 등록된 커뮤니티 일자리를 정해진 칸으로 다시 보내면(다시 읽음·다시 올린 글) 그 글의 내용·칸·위치를 새 글로 맞춘다. 칸은 그 원문에서 나온 값이라 원문도 함께 바꾼다.
  // 숨김·숨긴 이유·신뢰도·처음 수집 시각은 그대로. 관리자가 휴지통에 넣었거나 제목·급여·주소를 고친 글, 읽은 뒤 바뀐 글(updated_at)은 건드리지 않는다.
  let refreshed = 0, reopened = 0
  const REREAD = ['facts', 'employ', 'near', 'found_address', 'company', 'eligibility', 'period_text', 'fb'] // 새 글에 없으면 지우는 칸
  for (const r of rows.filter((x) => x.attrs.facts && haveKey.has(x.attrs.source_key))) {
    const q = await fetch(`${url}/rest/v1/listings?select=id,lat,title,price,address,attrs,updated_at&attrs-%3E%3Esource_key=eq.${r.attrs.source_key}&owner_id=eq.${encodeURIComponent(owner)}&limit=1`, { headers: H }).catch(() => null)
    const x = q?.ok ? (await q.json().catch(() => []))?.[0] : null
    if (!x) { pending.push(r.attrs.source_id); continue }
    const was = x.attrs ?? {}; const same = ['title', 'price', 'address'].every((k) => was.extracted?.[k] === undefined || (x[k] ?? '') === was.extracted[k])
    if (was.trashed || !same) continue
    await placeJob(r)
    const attrs = { ...Object.fromEntries(Object.entries(was).filter(([k]) => !REREAD.includes(k))), ...r.attrs, collected_at: was.collected_at ?? r.attrs.collected_at }
    if (was.posted_on > (r.attrs.posted_on ?? '')) attrs.posted_on = was.posted_on // 예전 글을 다시 읽어 보낸 것이면 더 늦은 게시일을 지킨다
    const reopen = !!was.auto_closed && !!r.attrs.posted_on && !isStale({ attrs }) // 오래돼 자동 마감한 자리가 다시 올라옴 → 되살림(사람이 마감한 글은 표시가 없어 그대로)
    if (reopen) { delete attrs.auto_closed; reopened++ }
    const body = { ...(reopen ? { expires_at: r.expires_at, always_open: r.always_open } : {}), title: r.title, description: r.description, price: r.price, address: r.address, city: r.city, attrs }
    if (r.lat != null) Object.assign(body, { lat: r.lat, lng: r.lng })
    else for (const k of ['near', 'found_address']) if (was[k]) attrs[k] = was[k] // 이번에 못 찾았으면 있던 좌표와 그 표시는 그대로
    const p = await fetch(`${url}/rest/v1/listings?id=eq.${x.id}&owner_id=eq.${encodeURIComponent(owner)}&updated_at=eq.${encodeURIComponent(x.updated_at)}`, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify(body) }).catch(() => null)
    const done = p?.ok ? await p.json().catch(() => null) : null
    if (Array.isArray(done) && done.length) refreshed++; else pending.push(r.attrs.source_id)
  }
  // 위치 확인 → 공개 판정: 회사·연락처(이미 필수)·급여를 읽었고 주소가 건물·번지 수준 좌표로 확인된 글만 공개(커뮤니티 일자리는 아래 기준), 나머지는 숨김으로 두고 이유를 남긴다(대략 위치로 대신하지 않음).
  let published = 0, searched = 0, reused = 0, kakao = 0, google = 0
  const tally = {} // 중고 사진을 옮긴 수·못 옮긴 이유별 건수
  const reasons = {} // 숨김 이유별 건수(단계 수집 검증 — 위치 못 찾음·지도 검색 장애·급여 없음 등을 실행 요약에서 가른다)
  for (const r of fresh) {
    const why = []
    const src = sourceDef(r.attrs.source)
    // 커뮤니티 일자리(Facebook 베트남인 그룹, 대표 2026-12-23): 하는 일 + 지역 + 전화번호(없으면 글쓴이 Facebook, 2026-12-26)가 있으면 공개. 회사·급여는 없으면 비워 두고(지어내지 않음),
    // 위치는 placeJob(번지·가게 이름은 정확한 핀, 역 이름만 있으면 '역 근처' 표시)으로 찾으며 못 찾으면 핀 없이 공개한다. 공공 기관 공고 기준은 그대로.
    const community = src?.type === 'community' && r.kind === 'job'; const goods = src?.type === 'community' && (r.kind === 'used' || r.kind === 'room')
    if (community) {
      if (!r.attrs.extracted.job) why.push('no_job')
      if (!r.city) why.push('no_address')
      if (!r.attrs.apply.channels.some((c) => c === 'phone' || c === 'facebook')) why.push('no_phone')
    } else if (goods) { // 개인 중고 물건·방: 사진(우리 보관함으로 옮긴 것)이나 값이 있어야 공개. 중고는 위치를 찾지 않고 적힌 지역만 보인다
      const shots = await storePhotos(photos.get(r.attrs.source_key) ?? [], { url, key, owner, name: r.attrs.source_key, tally })
      if (shots.length) { r.image_url = shots[0]; r.attrs.images = shots }
      if (!shots.length && !r.price) why.push('no_photo_price')
      if (r.kind === 'room' && !r.city) why.push('no_address') // 어느 지역인지 모르는 방은 올리지 않는다
    } else {
      if (!r.attrs.extracted.company) why.push('no_company')
      if (!r.price) why.push('no_price')
      if (!r.address) why.push('no_address')
    }
    if (community || (goods && r.address)) await placeJob(r) // 방도 일자리와 같게: 번지는 핀, 역 이름만 있으면 '역 근처'
    else if (r.address) {
      const key = siteKey(r.address); if (key) r.attrs.site_key = key
      const first = !memo.has(key ?? `@${r.address}`); const g = await locate(r.address, key)
      if (first && g.from === 'search') { searched++; if (g.by === 'kakao') kakao++; if (g.by === 'google') google++ } else reused++
      if (first && g.status) upstream[g.status] = (upstream[g.status] ?? 0) + 1
      if (g.error) why.push(`location_${g.error}`)
      else { r.lat = g.lat; r.lng = g.lng; r.attrs.geo = first && g.from === 'search' ? 'search' : 'reused'; r.attrs.geo_src = g.by } // geo_src = 좌표의 최초 출처(재사용해도 그대로)
    }
    // 수집원 목록에 없는 출처·허위 의심 문구는 숨김(이유를 남겨 관리자가 확인), 신뢰도는 확인된 사실만 기록
    if (!src) why.push('unknown_source')
    const trust = assessTrust({ source: src, company: r.attrs.extracted.company, located: r.lat != null && !r.attrs.near, contact: r.attrs.extracted.contact, text: r.description, deadline: !!r.expires_at })
    why.push(...trust.suspect.filter((w) => r.kind === 'job' || !(JOB_ONLY_SUSPECT.has(w) || (r.kind === 'room' && w === 'suspect_fee')))) // 방 글의 보증금(tiền cọc)은 원래 내는 돈
    r.attrs.trust = { level: trust.level, signals: trust.signals, ...(trust.biz_number ? { biz_number: trust.biz_number } : {}) }
    r.attrs.review = why
    r.hidden = why.length > 0
    if (!r.hidden) published++
    for (const w of why) reasons[w] = (reasons[w] ?? 0) + 1
  }
  let inserted = 0
  if (fresh.length) {
    const ins = await fetch(`${url}/rest/v1/listings`, { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify(fresh.map((r) => ({ ...r, owner_id: owner }))) }).catch(() => null)
    if (!ins?.ok) return res.status(502).json({ error: 'insert_failed' })
    inserted = fresh.length
  }
  return res.status(200).json({ received: items.length, inserted, published, hidden: inserted - published, renewed, refreshed, reopened, pending: [...new Set(pending)], closed: closedNow, changed, skipped, hidden_reasons: reasons, photos: tally, located: { searched, reused, kakao, google, ...(Object.keys(upstream).length ? { upstream } : {}) } })
}
