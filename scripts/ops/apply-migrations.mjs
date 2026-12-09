// supabase/migrations의 새 파일을 전용 프로젝트에 적용하고, 운영 확인 SQL(supabase/tests/*_production_check.sql)을 실행한다.
// CLAUDE.md 9절: 검사 통과 → master 병합 → 자동 적용 경로로만. 병합 전 브랜치에서는 실행을 거부한다.
// 파일 하나 = 한 번의 SQL 실행(한 트랜잭션). 실패하면 원문 오류 그대로 알리고 멈춘다(자동 재시도 없음).
import { existsSync, readdirSync, readFileSync } from 'node:fs'

// 실패 원인 확인용 읽기 전용 조회(상태를 바꾸지 않음). 조회 자체가 실패해도 원래 오류를 가리지 않는다.
async function diagnose(q, log) {
  try { log('진단(읽기 전용): ' + JSON.stringify(await q("select to_regclass('realtime.messages')::text as realtime_messages, (select string_agg(schema_name, ',' order by schema_name) from information_schema.schemata) as schemas, (select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations) as applied"))) } catch { /* 무시 */ }
}

export async function run({ env, fetch: f = fetch, migrationsDir = 'supabase/migrations', testsDir = `${migrationsDir}/../tests`, log = console.log }) {
  if (env.GITHUB_REF && env.GITHUB_REF !== 'refs/heads/master') throw new Error(`병합 전 브랜치(${env.GITHUB_REF})에서는 DB를 변경하지 않음 — master에서만 적용`)
  for (const k of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF']) if (!env[k]) throw new Error(`필요한 값이 없음: ${k}`)
  const q = async (query) => {
    const r = await f(`https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query }) })
    const text = await r.text()
    if (r.status >= 300) throw new Error(`SQL 실행 실패(HTTP ${r.status}): ${text.slice(0, 600)}`)
    return text ? JSON.parse(text) : []
  }
  await q('create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);')
  const applied = new Set((await q('select version from supabase_migrations.schema_migrations')).map((r) => String(r.version)))
  let n = 0
  for (const file of readdirSync(migrationsDir).filter((x) => /^\d+_.+\.sql$/.test(x)).sort()) {
    const [version, ...rest] = file.replace(/\.sql$/, '').split('_')
    if (applied.has(version)) continue
    const name = rest.join('_').replace(/'/g, "''")
    try { await q(`${readFileSync(`${migrationsDir}/${file}`, 'utf8')}\n;\ninsert into supabase_migrations.schema_migrations (version, name) values ('${version}', '${name}') on conflict do nothing;`) } catch (e) { await diagnose(q, log); throw e }
    n++; log(`적용: ${file}`)
  }
  for (const file of (existsSync(testsDir) ? readdirSync(testsDir) : []).filter((x) => /_production_check\.sql$/.test(x)).sort()) { await q(readFileSync(`${testsDir}/${file}`, 'utf8')); log(`운영 확인 SQL 통과: ${file}`) }
  log(`새로 적용 ${n}개.`)
  return { applied: n }
}

if (import.meta.url === `file://${process.argv[1]}`) run({ env: process.env }).catch((e) => { console.error('::error::' + e.message); process.exit(1) })
