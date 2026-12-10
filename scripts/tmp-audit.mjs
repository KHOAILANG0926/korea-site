const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const api = async (m, p) => { const r = await fetch(`https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}teamId=${team}`, { method: m, headers: { Authorization: `Bearer ${tok}` } }); return [r.status, await r.json().catch(() => null)] }
const [s, sh] = await api('GET', '/v1/env'); console.log('팀 공용 변수 조회', s, JSON.stringify((sh?.data ?? sh?.error ?? []).map?.((e) => ({ k: e.key, t: e.type, projects: e.projectId?.length, ids: e.projectId })) ?? sh))
const [, pr] = await api('GET', '/v9/projects?limit=50'); const j = pr.projects.find((p) => p.name === 'jobi')
const [, l] = await api('GET', `/v9/projects/${j.id}/env`)
console.log(JSON.stringify(l.envs.filter((e) => /ZALO|GOOGLE_PLACES/.test(e.key)).map((e) => ({ k: e.key, type: e.type, target: e.target, shared: e.sharedEnvVarId ?? null, created: e.createdAt }))))
console.log('프로젝트 id', JSON.stringify(pr.projects.map((p) => [p.name, p.id])))
