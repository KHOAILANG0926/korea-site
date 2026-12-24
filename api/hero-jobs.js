// 베트남 사이트(Việc gần tôi) PC 메인 배너에 보이는 한국 일자리 몇 건(대표 2026-12-24 "클릭을 하게 할 수 있는 유도 장치"). 읽기 전용이다.
// 비로그인 권한(anon)으로 읽어 화면에 이미 공개된 글만 나온다. 급여·하는 일·곳이 모두 적힌 일자리만 고르고, 없는 값은 지어내지 않는다.
// 회사 이름·연락처·원문은 내보내지 않는다. 5분 저장해 두고 다시 쓴다(배너 방문마다 DB를 읽지 않게).
import { kindName, placeShort } from '../src/platform/listings/jobWords.mjs'

export const MAX = 8
const MAX_PER_KIND = 3
const LANGS = ['vi', 'ko', 'en']
const UNITS = ['hour', 'day', 'month']
/** 배너는 한 줄이라 '로마자 (한글)'의 괄호는 뺀다(공고 화면에는 그대로 있음). */
const short = (s, lang) => (lang === 'ko' ? placeShort(s, lang) : placeShort(s, lang).replace(/\s*\([^()]*[가-힣][^()]*\)/g, '').trim())
const NEAR = { vi: (s) => `Gần ${s}`, ko: (s) => `${s} 근처`, en: (s) => `Near ${s}` }
const each = (fn) => Object.fromEntries(LANGS.map((l) => [l, fn(l)]))

export function heroJob(row) {
  const a = row?.attrs ?? {}; const f = a.facts; const pay = f?.pay
  if (!f || f.kind === '직원 모집' || !UNITS.includes(pay?.unit) || !Number.isInteger(pay?.min)) return null
  const near = (typeof a.near === 'string' && a.near) || f.station || ''; const spot = near || (typeof row.address === 'string' ? row.address.trim() : '')
  if (!spot) return null
  return { id: row.id, pay: { unit: pay.unit, min: pay.min }, role: each((l) => kindName(f.kind, l)), place: each((l) => (near ? NEAR[l](short(near, l)) : short(spot, l))) }
}

/** 새 글부터, 같은 일은 3건까지만 골라 여러 일이 섞여 보이게 한다. */
export function pickJobs(rows) {
  const out = []; const count = {}
  for (const row of rows) {
    const j = heroJob(row); if (!j || (count[j.role.ko] ?? 0) >= MAX_PER_KIND) continue
    count[j.role.ko] = (count[j.role.ko] ?? 0) + 1; out.push(j); if (out.length === MAX) break
  }
  return out
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const url = process.env.VITE_SUPABASE_URL; const anon = process.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anon) return res.status(503).json({ error: 'unavailable' })
  const q = `select=id,address,attrs&kind=eq.job&hidden=is.false&or=(expires_at.is.null,expires_at.gt.${encodeURIComponent(new Date().toISOString())})&attrs-%3Efacts=not.is.null&order=created_at.desc&limit=100`
  const r = await fetch(`${url}/rest/v1/listings?${q}`, { headers: { apikey: anon, Authorization: `Bearer ${anon}` } }).catch(() => null)
  const rows = r?.ok ? await r.json().catch(() => null) : null
  if (!Array.isArray(rows)) return res.status(502).json({ error: 'lookup_failed' })
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600')
  return res.status(200).json({ jobs: pickJobs(rows) })
}
