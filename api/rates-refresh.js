// 환율 하루 한 번 갱신(대표 2026-12-13 "무료 자동 갱신, 하루 한 번 서버에서 갱신해 DB에 저장").
// Vercel 예약 실행(vercel.json crons, 하루 1번)이 부른다. 출처: ExchangeRate-API 공개 주소(열쇠·요금 없음, 하루 1번 갱신).
//   이용 조건(공식 문서 docs/free): 캐시·상업적 환산 사용 가능, 재배포 금지, 환율을 쓰는 화면에 출처 링크 "Rates By Exchange Rate API" 표시(WageText).
// 받은 USD 기준 환율로 '1 통화 = 몇 동'을 계산해 save_exchange_rates(서버 열쇠 전용)로 저장한다. VND·KRW가 없거나 이상하면 저장하지 않는다(어제 값 유지).
// 20시간 안에 이미 갱신했으면 다시 받지 않는다(누가 주소를 여러 번 불러도 외부 요청은 하루 1번). CRON_SECRET이 있으면 그것도 확인한다.
// 서버 환경변수: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY(기존 값).
export const SOURCE_URL = 'https://open.er-api.com/v6/latest/USD'
/** 급여 화면의 나라별 통화(src/platform/listings/wage.ts BY_COUNTRY와 같은 목록 — 시험이 대조) 중 동을 뺀 것 */
export const CURRENCIES = ['KRW', 'JPY', 'CNY', 'USD', 'THB', 'PHP', 'IDR', 'MNT', 'UZS']
const MIN_GAP_MS = 20 * 3600 * 1000

/** USD 기준 환율 → { 통화: 1 통화당 동 }. VND·KRW가 없으면 null. */
export function toVndRates(json) {
  const r = json?.rates; const vnd = Number(r?.VND)
  if (json?.result !== 'success' || !(vnd > 0) || !(Number(r?.KRW) > 0)) return null
  const out = {}
  for (const c of CURRENCIES) { const x = Number(r[c]); if (x > 0) { const v = Math.round((vnd / x) * 1e6) / 1e6; if (v > 0 && v < 1e6) out[c] = v } }
  return out
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'unauthorized' })
  const url = process.env.VITE_SUPABASE_URL; const svc = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !svc) return res.status(503).json({ error: 'unavailable' })
  const h = { apikey: svc, Authorization: `Bearer ${svc}`, 'content-type': 'application/json' }
  const last = await fetch(`${url}/rest/v1/exchange_rates?select=updated_at&currency=eq.KRW`, { headers: h }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  const at = Date.parse(last?.[0]?.updated_at ?? '')
  if (Number.isFinite(at) && Date.now() - at < MIN_GAP_MS) return res.status(200).json({ skipped: 'fresh' })
  const src = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(10000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  const rates = toVndRates(src)
  if (!rates) return res.status(502).json({ error: 'source_failed' })
  const day = String(src.time_last_update_utc ?? '').slice(5, 16).trim()
  const sv = await fetch(`${url}/rest/v1/rpc/save_exchange_rates`, { method: 'POST', headers: h, body: JSON.stringify({ r: rates, src: `ExchangeRate-API ${day}`.slice(0, 80) }) }).catch(() => null)
  if (!sv?.ok) return res.status(502).json({ error: 'save_failed' })
  return res.status(200).json({ saved: Object.keys(rates).length })
}
