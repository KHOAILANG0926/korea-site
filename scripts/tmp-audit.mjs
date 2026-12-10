const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const r = await fetch(`https://api.vercel.com/v9/projects/prj_dknSvxfFPs0q3ZvWseuM4fg5e1wG/env?teamId=${team}`, { headers: { Authorization: `Bearer ${tok}` } }); const j = await r.json()
console.log('환경변수', j.envs.map((e) => e.key).sort().join(' '))
const z = await fetch('https://korea-site-psi.vercel.app/api/zalo-token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); console.log('zalo함수', z.status, (await z.text()).slice(0, 160))
const rel = await fetch('https://103-221-223-71.sslip.io/zalo/me', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); console.log('중계 서버(열쇠 없이)', rel.status)
