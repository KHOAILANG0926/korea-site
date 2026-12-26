const H={'user-agent':'Mozilla/5.0'}
const r=await fetch('https://opendata.hira.or.kr/op/opc/selectOpenData.do?sno=11925',{headers:H});const t=await r.text();const ck=(r.headers.getSetCookie?.()??[]).map(c=>c.split(';')[0]).join('; ')
const i=t.indexOf('2026.9.zip');console.log('O',t.slice(i-900,i+60).replace(/\s+/g,' '))
const srcs=[...t.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>new URL(m[1],'https://opendata.hira.or.kr').href).filter(u=>u.includes('hira'))
for(const [n,s] of [['page',t],...await Promise.all(srcs.map(async u=>[u,await(await fetch(u,{headers:H})).text().catch(()=>'')]))])for(const m of s.matchAll(/(function\s+\w*(?:[dD]own)\w*\s*\(|\w*[dD]own\w*\s*[:=]\s*function)/g))console.log('O',n.slice(-60),s.slice(m.index,m.index+700).replace(/\s+/g,' '))
