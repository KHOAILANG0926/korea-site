// 읽기 전용·이름만 조회(값 출력·복사 없음)
const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const g = async (p) => { const r = await fetch(`https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}teamId=${team}`, { headers: { Authorization: `Bearer ${tok}` } }); return [r.status, await r.json().catch(() => null)] }
const [s, pr] = await g('/v9/projects?limit=50'); console.log('프로젝트 조회', s, (pr?.projects ?? []).map((p) => p.name).join(', '))
const want = /^(ANTHROPIC_API_KEY|GOOGLE_PLACES_API_KEY|GOOGLE_MAPS_API_KEY|ZALO_.*|VITE_ZALO_.*|GEOCODE_REFERER)$/
for (const p of pr?.projects ?? []) {
  const [es, ev] = await g(`/v9/projects/${p.id}/env`)
  console.log(p.name, es, (ev?.envs ?? []).filter((e) => want.test(e.key)).map((e) => `${e.key}[${e.target?.join('/')}]`).join(' '))
}
