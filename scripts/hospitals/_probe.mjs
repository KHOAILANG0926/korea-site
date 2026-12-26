const H={'user-agent':'Mozilla/5.0'}
const r=await fetch('https://opendata.hira.or.kr/op/opc/selectOpenData.do?sno=11925',{headers:H});const t=await r.text()
const srcs=[...t.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>new URL(m[1],'https://opendata.hira.or.kr').href).filter(u=>u.includes('hira')&&!/jquery|highchart|ckeditor/.test(u))
console.log('O',srcs.join(' '))
for(const [n,s] of [['page',t],...await Promise.all(srcs.map(async u=>[u,await(await fetch(u,{headers:H})).text().catch(()=>'')]))]){for(const m of s.matchAll(/fileDown/g)){const q=s.slice(m.index-60,m.index+500).replace(/\s+/g,' ');if(/href="javascript:fn_f/.test(q.slice(0,70)))continue;console.log('O',n.slice(-40),q)}}
for(const m of t.matchAll(/<form[^>]*>/g))console.log('O',m[0])
