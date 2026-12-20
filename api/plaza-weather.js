// Public observations at Gimpo airport (RKSS, Seoul). No API key, no user data.
// NOAA AWC updates METAR generally hourly: share CDN cache rather than per-user calls.
const URL='https://aviationweather.gov/api/data/metar?ids=RKSS&format=json'
export function parseObservation(rows, now=Date.now()) {
  if (!Array.isArray(rows)) return null
  const row=rows.find(r=>r?.icaoId==='RKSS')
  if (!row) return null
  const observed=typeof row.obsTime==='number'?row.obsTime*1000:Date.parse(row.reportTime??'')
  if (!Number.isFinite(observed)||observed>now+300000||now-observed>3*3600000) return null
  const codes=String(row.wxString??'').toUpperCase()
  const clouds=Array.isArray(row.clouds)?row.clouds.map(c=>String(c.cover??'')):[]
  const condition=/SN|SG|PL/.test(codes)?'snow':/RA|DZ|TS|SH/.test(codes)?'rain':clouds.some(c=>['BKN','OVC','VV'].includes(c))||/FG|BR/.test(codes)?'cloudy':'clear'
  return {condition,observedAt:new Date(observed).toISOString(),source:'RKSS METAR',temp:typeof row.temp==='number'?row.temp:null}
}
let last=null, pending=null, next=0
export default async function handler(req,res) {
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).end()}
  const now=Date.now()
  if(now>=next&&!pending){
    next=now+10*60000
    pending=fetch(URL,{headers:{'User-Agent':'GlobalHub-plaza-weather/1.0 (Seoul community plaza)'},signal:AbortSignal.timeout(8000)})
      .then(r=>r.ok?r.json():null).then(rows=>{const parsed=parseObservation(rows);if(parsed)last=parsed}).catch(()=>{}).finally(()=>{pending=null})
  }
  if(pending)await pending
  if(!last||now-Date.parse(last.observedAt)>3*3600000){res.setHeader('Cache-Control','public, s-maxage=120');return res.status(503).json({condition:'unknown',source:'RKSS METAR'})}
  res.setHeader('Cache-Control','public, max-age=120, s-maxage=600, stale-while-revalidate=120')
  return res.status(200).json(last)
}
