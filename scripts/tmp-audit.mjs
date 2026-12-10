// 대표 승인(JOBI 값 5개 재사용 + KOREA 서비스 키 등록). 값은 출력하지 않는다. JOBI는 읽기만, 쓰기는 korea-site만.
const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const api = async (m, p, body) => { const r = await fetch(`https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}teamId=${team}`, { method: m, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return [r.status, await r.json().catch(() => null)] }
const [, pr] = await api('GET', '/v9/projects?limit=50'); const id = (n) => pr.projects.find((p) => p.name === n).id
const put = async (k, v, type = 'encrypted') => { const [s, j] = await api('POST', `/v10/projects/${id('korea-site')}/env?upsert=true`, { key: k, value: v, type, target: ['production'] }); console.log(k, '등록', s, s >= 300 ? JSON.stringify(j?.error?.message) : `길이 ${v.length}`) }
const [, list] = await api('GET', `/v9/projects/${id('jobi')}/env?decrypt=true`)
for (const k of ['GOOGLE_PLACES_API_KEY', 'VITE_ZALO_APP_ID', 'ZALO_APP_SECRET', 'ZALO_RELAY_URL', 'ZALO_RELAY_KEY']) {
  const e = list.envs.find((x) => x.key === k && x.target?.includes('production'))
  if (!e) { console.log(k, '원본 없음'); continue }
  if (!e.value) { console.log(k, `값 읽기 불가(type=${e.type})`); continue }
  await put(k, e.value)
}
const r = await fetch(`https://api.supabase.com/v1/projects/wuorkrreiryqrfhajgwz/api-keys?reveal=true`, { headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } })
const keys = await r.json().catch(() => []); const sr = Array.isArray(keys) && keys.find((k) => k.name === 'service_role' || k.type === 'secret')
if (sr?.api_key) await put('SUPABASE_SERVICE_ROLE_KEY', sr.api_key); else console.log('SUPABASE_SERVICE_ROLE_KEY 읽기 실패', r.status)
