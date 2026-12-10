const tok = process.env.VERCEL_TOKEN, team = 'team_48tvt6TTdvSNgfLZLMM3bcRi'
const r = await fetch(`https://api.vercel.com/v9/projects/prj_dknSvxfFPs0q3ZvWseuM4fg5e1wG/env?teamId=${team}`, { headers: { Authorization: `Bearer ${tok}` } }); const j = await r.json()
console.log('환경변수', j.envs.map((e) => `${e.key}[${e.target.join('/')},${e.type}]`).join(' '))
