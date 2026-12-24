// 모임 글(Facebook) 일자리를 며칠 두는가 — 자동 마감(close-old-jobs.js)과 되살리기(ingest.js)가 같은 기준을 쓴다.
export const KEEP_DAYS = 14
const DAY = 86400000
/** 원문 글이 올라온 날(수집기가 보낸 YYYY-MM-DD). 실제 날짜가 아니거나 앞날이면 빈 값. */
export function postedOn(v, now = Date.now()) {
  const s = String(v ?? ''); const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(`${s}T00:00:00Z`) : NaN
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s && t <= now + DAY ? s : ''
}
/** 올라온 날(없으면 등록한 때)부터 KEEP_DAYS일이 지났는가 */
export const isStale = (x, now = Date.now()) => { const t = Date.parse(postedOn(x.attrs?.posted_on, now) || x.created_at || ''); return Number.isFinite(t) && now - t >= KEEP_DAYS * DAY }
