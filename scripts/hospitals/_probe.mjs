const H={'user-agent':'Mozilla/5.0'}
for(const id of ['15051059','15040223']){
 const r=await fetch(`https://www.data.go.kr/data/${id}/fileData.do`,{headers:H});const h=await r.text()
 console.log('P',id,[...new Set([...h.matchAll(/uddi:[0-9a-zA-Z_-]+/g)].map(m=>m[0]))].join(' '))
 for(const m of h.matchAll(/fn_fileDataDown\([^)]*\)|fileDownload[^"'\s]{0,200}|FILE_\d+|goDownload[^)]*\)|"contentUrl"[^,]*|window\.open\([^)]*\)/g))console.log('P',m[0].slice(0,300))
 const i=h.indexOf('다운로드</button>');console.log('P',h.slice(Math.max(0,i-900),i+20).replace(/\s+/g,' '))
}
const p=await(await fetch('https://data.seoul.go.kr/dataList/OA-12646/S/1/datasetView.do',{headers:H})).text()
for(const m of p.matchAll(/action="[^"]*"|<input type="hidden"[^>]*>|downloadFile\([^)]*\)|datafile[^"' ]*/g))console.log('S',m[0].slice(0,200))
