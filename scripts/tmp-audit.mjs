const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const api = async (m, p) => { const r = await fetch(`https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}teamId=${team}`, { method: m, headers: { Authorization: `Bearer ${tok}` } }); return [r.status, await r.json().catch(() => null)] }
const [, pr] = await api('GET', '/v9/projects?limit=50'); const kid = pr.projects.find((p) => p.name === 'korea-site').id
const [, l] = await api('GET', `/v9/projects/${kid}/env`)
for (const e of l.envs.filter((x) => x.key === 'VITE_ZALO_APP_ID')) { const [s] = await api('DELETE', `/v9/projects/${kid}/env/${e.id}`); console.log('잘못 복사된 VITE_ZALO_APP_ID 제거', s) }
const [, l2] = await api('GET', `/v9/projects/${kid}/env`); console.log('korea-site 환경변수 이름:', l2.envs.map((x) => x.key).join(', '))
