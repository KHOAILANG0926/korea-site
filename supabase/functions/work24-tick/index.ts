// 고용24 정기 수집 함수(Supabase Edge Function). pg_cron이 collector_call()로 부른다(public.collector_* — migration 20261227000000_collector).
// 부르는 쪽 확인: 요청 머리글 x-collector-key가 DB 금고(vault)의 collector_cron_key와 같아야 한다(값은 DB 안에서 만들어 DB 안에만 있음 — 함수는 서비스 열쇠로 같은지만 묻는다).
// 서비스 열쇠·공개 열쇠·주소는 Supabase가 함수에 넣어 주는 값, 등록 입구 열쇠(INGEST_TOKEN)는 functions-deploy 워크플로가 넣는 함수 비밀값(수동 수집기와 같은 값).
// 응답은 바로 돌려주고(202) 실제 수집은 뒤에서 한 번(기본 120초 안) 돈다. 결과는 collector_runs·collector_state.last_result에 남는다.
import { TASKS, ingestClient, restStore, runTask } from '../_shared/collector.js'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const env = (k: string) => Deno.env.get(k) ?? ''
const json = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'method' })
  const url = env('SUPABASE_URL'), service = env('SUPABASE_SERVICE_ROLE_KEY'), anon = env('SUPABASE_ANON_KEY'), token = env('INGEST_TOKEN')
  if (!url || !service || !anon || !token) return json(503, { error: 'unavailable' })
  const store = restStore(url, service, anon)
  const key = req.headers.get('x-collector-key') ?? ''
  if (!/^[0-9a-f]{64}$/.test(key) || !(await store.keyOk(key).catch(() => false))) return json(401, { error: 'unauthorized' })
  const body = await req.json().catch(() => ({}))
  const task = String(body?.task ?? '')
  if (!TASKS.includes(task)) return json(400, { error: 'task' })
  const ingest = ingestClient(env('INGEST_BASE') || 'https://korea-site-psi.vercel.app', token)
  const work = runTask(task, { store, ingest, fetch, sleep: (ms: number) => new Promise((r) => setTimeout(r, ms)), now: () => Date.now(), budgetMs: 120000 })
    .then((r) => console.log(JSON.stringify({ task, ...r })), (e) => console.error(task, String(e)))
  EdgeRuntime.waitUntil(work)
  return json(202, { started: task })
})
