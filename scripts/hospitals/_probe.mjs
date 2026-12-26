const H={'user-agent':'Mozilla/5.0'};const seen=new Set()
for(const q of ['외국어 병원','외국어 진료','통역 병원','통역 의료','외국인 진료','다국어 병원','외국인 병원','외국인근로자 의료','외국어 약국','외국어 치과','의료통역','타깃국가 의료기관','유치대상국가']){
 const h=await(await fetch('https://www.data.go.kr/tcs/dss/selectDataSetList.do?dType=FILE&perPage=40&keyword='+encodeURIComponent(q),{headers:H})).text()
 for(const m of h.matchAll(/href="\/data\/(\d+)\/fileData\.do[^"]*"[^>]*>([\s\S]*?)<\/a>/g)){if(seen.has(m[1]))continue;seen.add(m[1]);console.log('DS',m[1],m[2].replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim())}}
const p=await(await fetch('https://data.seoul.go.kr/dataList/OA-12646/S/1/datasetView.do',{headers:H})).text();console.log('SEOUL',p.length,[...p.matchAll(/(infId|infSeq|serviceKind|srvType|"seq")[^<]{0,120}/g)].slice(0,12).map(m=>m[0]).join(' | '))
