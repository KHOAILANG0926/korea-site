const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const api = async (m, p, body) => { const r = await fetch(`https://api.vercel.com${p}${p.includes('?') ? '&' : '?'}teamId=${team}`, { method: m, headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); return [r.status, await r.json().catch(() => null)] }
const J = 'prj_l6tTPI7w8Kfz3cu2DiWzPpgKtGLU', K = 'prj_dknSvxfFPs0q3ZvWseuM4fg5e1wG'
const [, l] = await api('GET', `/v9/projects/${J}/env`)
const e = l.envs.find((x) => x.key === 'VITE_ZALO_APP_ID' && x.target.includes('production'))
const [s, one] = await api('GET', `/v1/projects/${J}/env/${e.id}`)
const v = one?.value; console.log('앱 ID 단건 조회', s, v ? `길이 ${v.length}, 숫자만 ${/^\d+$/.test(v)}` : '값 없음')
if (v && v.length < 40) { const [ps, pj] = await api('POST', `/v10/projects/${K}/env?upsert=true`, { key: 'VITE_ZALO_APP_ID', value: v, type: 'encrypted', target: ['production'] }); console.log('등록', ps) }
