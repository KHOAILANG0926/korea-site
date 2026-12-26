// 공공데이터포털(data.go.kr) 공개 파일을 로그인 없이 내려받는다. 사용: node fetch.mjs <폴더> <번호...>
import { mkdirSync, writeFileSync } from 'node:fs'
const [, , dir, ...ids] = process.argv
const H = { 'user-agent': 'Mozilla/5.0', 'accept-language': 'ko' }; const base = 'https://www.data.go.kr'
mkdirSync(dir, { recursive: true })
for (const id of ids) {
  try {
    const r = await fetch(`${base}/data/${id}/fileData.do`, { headers: H }); const html = await r.text(); const cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ')
    const uddi = /uddi:[0-9a-zA-Z_-]+/.exec(html)?.[0]
    const j = await (await fetch(`${base}/tcs/dss/selectFileDataDownload.do?publicDataPk=${id}&publicDataDetailPk=${encodeURIComponent(uddi ?? '')}&fileExtsn=csv`, { headers: { ...H, cookie, referer: `${base}/data/${id}/fileData.do` } })).json()
    const file = j.atchFileId ?? j.fileDataRegistVO?.atchFileId; const sn = j.fileDetailSn ?? j.fileDataRegistVO?.fileDetailSn ?? 1; const name = j.dataSetFileDetailInfo?.dataNm ?? j.fileDataRegistVO?.orginlFileNm ?? id
    const d = await fetch(`${base}/cmm/cmm/fileDownload.do?atchFileId=${file}&fileDetailSn=${sn}&insertDataPrcus=N`, { headers: { ...H, cookie, referer: `${base}/data/${id}/fileData.do` } })
    const buf = Buffer.from(await d.arrayBuffer()); const zip = buf.subarray(0, 2).toString() === 'PK'
    writeFileSync(`${dir}/${id}.${zip ? 'zip' : 'csv'}`, buf); console.log(id, r.status, uddi, name, file, d.status, d.headers.get('content-disposition'), buf.length)
    if (!file) console.log(JSON.stringify(j).slice(0, 1500))
  } catch (e) { console.log(id, 'ERR', String(e), e?.cause?.code) }
}
