const H={'user-agent':'Mozilla/5.0'}
const t=await(await fetch('https://opendata.hira.or.kr/op/opc/selectOpenData.do?sno=11925',{headers:H})).text()
for(const m of t.matchAll(/AddUploadedFile[^;]{0,400};/g))if(/2026\.9|2026\.6/.test(m[0]))console.log('O',m[0].replace(/\s+/g,' '))
console.log('O',t.match(/340953[\s\S]{0,400}/g)?.map(s=>s.replace(/\s+/g,' ')).join(' ## ').slice(0,1500))
const c=await(await fetch('https://opendata.hira.or.kr/js/dext5upload/dextController.js?t=261126',{headers:H})).text();for(const m of c.matchAll(/(HandlerUrl|handler|\.do|InitXml|config)[^;\n]{0,160}/gi))console.log('C',m[0].slice(0,200))
const h=await(await fetch('https://www.data.go.kr/data/15051059/fileData.do',{headers:H})).text();for(const m of h.matchAll(/fn_fileDataDown/g))console.log('D',h.slice(m.index-300,m.index+900).replace(/\s+/g,' '))
for(const u of ['/tcs/dss/selectFileDataDownload.do','/tcs/dss/selectHistAndCsvData.do','/tcs/dss/selectDpkFileDownload.do']){const j=await(await fetch('https://www.data.go.kr'+u+'?publicDataPk=15051059&publicDataDetailPk='+encodeURIComponent('uddi:e1fd9796-73e3-417a-80ff-c082d9fa080f')+'&atchFileId=&fileDetailSn=1&fileExtsn=zip',{headers:H})).text();console.log('J',u,j.length,(j.match(/"(atchFileId|fileDetailSn|linkUrl|status|orginlFileNm|streFileNm|fileUrl|downloadUrl|errorDc|dwldUrl)":[^,}]*/g)??[]).join(' '),j.slice(-600).replace(/\s+/g,' '))}
