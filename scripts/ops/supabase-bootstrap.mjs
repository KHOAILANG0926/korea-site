// 전용 Supabase 프로젝트 준비·마이그레이션 적용·로그인 설정을 API로 처리한다(대표 계정의 접근 토큰 1개만 필요).
// 모드: bootstrap(조직·프로젝트 생성/확인 → 마이그레이션 → Vercel 환경변수 → 인증 설정) / migrate(대기 중인 마이그레이션만).
// 비밀값(토큰·키·비밀번호)은 로그에 출력하지 않는다. 이 파일은 시험 가능하도록 fetch·환경을 주입받는다.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

const SB = 'https://api.supabase.com'
const VC = 'https://api.vercel.com'
// 대표가 만든 전용 조직만 대상으로 한다. 다른 조직(JOBI 등)의 프로젝트는 목록에서도 걸러 접근하지 않는다.
export const NAMES = { org: 'korea-site-bootstrap', project: 'korea-global-hub', region: 'ap-northeast-2' }

export async function run({ mode = 'bootstrap', env, fetch: f = fetch, migrationsDir = 'supabase/migrations', testsDir = `${migrationsDir}/../tests`, log = console.log }) {
  // 운영 DB 변경은 '검사 통과 → 병합 → 자동 적용' 경로로만(CLAUDE.md 9절): 병합 전 브랜치에서는 읽기 전용 모드(check·ref)만 허용.
  if ((mode === 'bootstrap' || mode === 'migrate') && env.GITHUB_REF && env.GITHUB_REF !== 'refs/heads/master') throw new Error(`병합 전 브랜치(${env.GITHUB_REF})에서는 DB를 변경하지 않음 — master에서 실행`)
  const need = (k) => { if (!env[k]) throw new Error(`필요한 값이 없음: ${k}`); return env[k] }
  const sb = async (method, path, body, ok = [200, 201]) => {
    const r = await f(SB + path, { method, headers: { Authorization: `Bearer ${need('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const text = await r.text(); let json = null; try { json = text ? JSON.parse(text) : null } catch { /* 본문이 JSON 아님 */ }
    if (r.status === 403 && /permission/i.test(text)) throw new Error(`접근 토큰에 필요한 권한이 없음 — 전체 권한(Full access) 토큰으로 다시 만들어 SUPABASE_ACCESS_TOKEN을 교체하세요. (${method} ${path}: ${text.slice(0, 160)})`)
    if (!ok.includes(r.status)) throw new Error(`Supabase ${method} ${path} → ${r.status} ${text.slice(0, 200)}`)
    return json
  }
  const vc = async (method, path, body) => {
    const sep = path.includes('?') ? '&' : '?'
    const r = await f(`${VC}${path}${sep}teamId=${need('VERCEL_ORG_ID')}`, { method, headers: { Authorization: `Bearer ${need('VERCEL_TOKEN')}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const text = await r.text(); if (r.status >= 300) throw new Error(`Vercel ${method} ${path} → ${r.status} ${text.slice(0, 200)}`)
    return text ? JSON.parse(text) : null
  }

  // 1) 조직·프로젝트(JOBI와 분리된 새 조직)
  const orgs = (await sb('GET', '/v1/organizations')) ?? []
  const org = orgs.find((o) => o.name === NAMES.org || o.slug === NAMES.org)
  if (!org) throw new Error(`조직 ${NAMES.org}을(를) 찾지 못함(토큰이 그 조직 소유자 계정의 것인지 확인)`)
  const mine = (p) => [org.id, org.slug].filter(Boolean).some((x) => x === p.organization_id || x === p.organization_slug)
  let ref
  const found = ((await sb('GET', '/v1/projects')) ?? []).filter(mine).find((p) => p.name === NAMES.project)
  if (found) ref = found.id ?? found.ref
  else if (mode !== 'bootstrap') throw new Error('전용 프로젝트가 아직 없음(bootstrap 먼저)')
  else {
    const created = await sb('POST', '/v1/projects', { name: NAMES.project, organization_slug: org.slug ?? org.id, db_pass: randomBytes(24).toString('base64url'), region_selection: { type: 'specific', code: NAMES.region } })
    ref = created.id ?? created.ref
    log(`프로젝트 생성 요청 완료(ref ${ref}).`)
  }
  if (mode === 'ref') return { ref, url: `https://${ref}.supabase.co` }
  for (let i = 0; i < 60; i++) { // 최대 약 10분
    const p = await sb('GET', `/v1/projects/${ref}`)
    if (p?.status === 'ACTIVE_HEALTHY') break
    if (i === 59) throw new Error(`프로젝트가 아직 준비되지 않음(상태 ${p?.status})`)
    await new Promise((r) => setTimeout(r, env.POLL_MS ? Number(env.POLL_MS) : 10_000))
  }

  // 2) 권한 사전 점검: 변경 전에 필요한 권한을 한 번에 확인해 모자란 것을 모아서 알린다(토큰을 반복 재발급하지 않게).
  const missing = new Set()
  const probe = async (label, method, path, body) => {
    const r = await f(SB + path, { method, headers: { Authorization: `Bearer ${need('SUPABASE_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const t = await r.text()
    if (r.status === 403) { try { for (const m of JSON.parse(t).error?.missing_permissions ?? []) missing.add(m) } catch { /* 형식 다름 */ } if (!/missing_permissions/.test(t)) missing.add(`${label}(403: 이 프로젝트가 토큰 범위 밖일 수 있음)`) }
    else if (r.status >= 400) missing.add(`${label}(HTTP ${r.status}: ${t.slice(0, 120)})`)
    try { return JSON.parse(t) } catch { return null }
  }
  await probe('API 키 읽기', 'GET', `/v1/projects/${ref}/api-keys`)
  const cfg = await probe('인증 설정 읽기', 'GET', `/v1/projects/${ref}/config/auth`)
  await probe('DB 쿼리 읽기', 'POST', `/v1/projects/${ref}/database/query`, { query: 'select 1' })
  const w = await probe('DB 읽기·쓰기', 'POST', `/v1/projects/${ref}/database/query`, { query: 'create temporary table _perm_probe (x int); drop table _perm_probe;' })
  if (w && /read-only|permission denied/i.test(JSON.stringify(w))) missing.add('Database 읽기·쓰기(현재 읽기 전용)')
  if (cfg && typeof cfg.site_url === 'string') await probe('인증 설정 쓰기', 'PATCH', `/v1/projects/${ref}/config/auth`, { site_url: cfg.site_url }) // 값은 그대로(변경 없음)
  if (missing.size) throw new Error(`접근 토큰에 모자란 권한: ${[...missing].join(' | ')}`)
  log('권한 사전 점검 통과.')
  if (mode === 'check') return { ref, ok: true }

  // 3) 마이그레이션: SQL 실행 API로 파일마다 한 번(한 트랜잭션)에 적용하고 supabase_migrations 기록에 남긴다. 이미 적용된 것은 건너뜀.
  const q = (query) => sb('POST', `/v1/projects/${ref}/database/query`, { query })
  await q('create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);')
  const files = readdirSync(migrationsDir).filter((n) => /^\d+_.+\.sql$/.test(n)).sort()
  const applied = new Set(((await q('select version from supabase_migrations.schema_migrations')) ?? []).map((r) => String(r.version)))
  let n = 0
  for (const file of files) {
    const [version, ...rest] = file.replace(/\.sql$/, '').split('_')
    if (applied.has(version)) continue
    const name = rest.join('_').replace(/'/g, "''")
    await q(`${readFileSync(`${migrationsDir}/${file}`, 'utf8')}\n;\ninsert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${name}') on conflict do nothing;`)
    n++; log(`마이그레이션 적용: ${file}`)
  }
  for (const file of (existsSync(testsDir) ? readdirSync(testsDir) : []).filter((n) => /_production_check\.sql$/.test(n)).sort()) { await q(readFileSync(`${testsDir}/${file}`, 'utf8')); log(`운영 확인 SQL 통과: ${file}`) }
  log(`마이그레이션: 새로 ${n}개 적용, ${files.length - n}개는 이미 적용됨.`)
  if (mode === 'migrate') return { ref, applied: n }

  // 4) 공개 주소·공개 키 → Vercel 프로젝트 환경변수(서버에 보관, 저장소에는 안 둠)
  const keys = await sb('GET', `/v1/projects/${ref}/api-keys`)
  const anon = (keys ?? []).find((k) => k.name === 'anon')?.api_key
  if (!anon) throw new Error('공개(anon) 키를 찾지 못함')
  const url = `https://${ref}.supabase.co`
  const pid = need('VERCEL_PROJECT_ID')
  for (const [key, value] of [['VITE_SUPABASE_URL', url], ['VITE_SUPABASE_ANON_KEY', anon]])
    await vc('POST', `/v10/projects/${pid}/env?upsert=true`, { key, value, type: 'plain', target: ['production', 'preview'] })
  log('Vercel 환경변수(VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY) 설정 완료.')

  // 5) 인증 설정: 사이트 주소·리디렉션, Google(값이 있을 때만)
  const doms = (await vc('GET', `/v9/projects/${pid}/domains`))?.domains ?? []
  const site = doms.map((d) => d.name).filter((d) => d.endsWith('.vercel.app') && !d.includes('-git-')).sort((a, b) => a.length - b.length)[0]
  const patch = {}
  if (site) { patch.site_url = `https://${site}`; patch.uri_allow_list = `https://${site}/**,https://*-mshw1895-6089s-projects.vercel.app/**` }
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) Object.assign(patch, { external_google_enabled: true, external_google_client_id: env.GOOGLE_CLIENT_ID, external_google_secret: env.GOOGLE_CLIENT_SECRET })
  else log('Google 클라이언트 값이 없어 Google 로그인 설정은 건너뜀.')
  if (Object.keys(patch).length) await sb('PATCH', `/v1/projects/${ref}/config/auth`, patch, [200, 201, 204])
  log(`인증 설정 완료(site=${site ?? '미확인'}). Google 콜백 주소: ${url}/auth/v1/callback`)
  return { ref, url, site, applied: n }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const mode = process.argv[2] ?? 'bootstrap'
  run({ mode, env: process.env }).then((r) => { if (mode === 'ref') console.log(r.ref) }).catch((e) => { console.error('::error::' + e.message); process.exit(1) })
}
