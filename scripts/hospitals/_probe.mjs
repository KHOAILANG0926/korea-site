const H={'user-agent':'Mozilla/5.0'};const b='https://www.data.go.kr'
const h=await(await fetch(b+'/data/15051059/fileData.do',{headers:H})).text()
const srcs=[...h.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>new URL(m[1],b).href).filter(u=>u.includes('data.go.kr'))
for(const [n,t] of [['page',h],...await Promise.all(srcs.map(async u=>[u,await(await fetch(u,{headers:H})).text().catch(()=>'')]))]){
 let i=-1;while((i=t.search(/function\s+fn_fileDataDown|fn_fileDataDown\s*=\s*function/)) >=0){console.log('F',n,t.slice(i,i+3500).replace(/\s+/g,' '));break}}
const j=await(await fetch(b+'/tcs/dss/selectFileDataDownload.do?publicDataPk=15051059&publicDataDetailPk='+encodeURIComponent('uddi:e1fd9796-73e3-417a-80ff-c082d9fa080f')+'&fileExtsn=csv',{headers:H})).text();console.log('J',j.slice(0,2500))
const o=await fetch('https://opendata.hira.or.kr/op/opc/selectOpenData.do?sno=11925',{headers:H}).catch(e=>({status:String(e),text:async()=>''}));const ot=await o.text();console.log('O',o.status,ot.length);for(const m of ot.matchAll(/fnFileDown[^)]*\)|fileDown[^"' ]{0,120}|[^>"']*전국 병의원[^<"']*/g))console.log('O',m[0].slice(0,200))
