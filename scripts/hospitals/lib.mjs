// 병원 자료 합치기의 순수 함수(시험: build.test.ts). 원문에 없는 언어·시간은 만들지 않는다.
import { placeText } from '../../src/platform/listings/jobWords.mjs'

export function decode(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf) } catch { return new TextDecoder('euc-kr').decode(buf) } }
export function parseCsv(text) {
  const rows = []; let row = []; let v = ''; let q = false; const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) { const c = s[i]
    if (q) { if (c === '"') { if (s[i + 1] === '"') { v += '"'; i++ } else q = false } else v += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(v); v = '' }
    else if (c === '\n') { row.push(v.replace(/\r$/, '')); rows.push(row); row = []; v = '' }
    else v += c }
  if (v || row.length) { row.push(v); rows.push(row) }
  const head = rows.shift().map((h) => h.replace(/^\uFEFF/, '').trim())
  return rows.filter((r) => r.length > 1).map((r) => Object.assign(Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])), { _0: (r[0] ?? '').trim() }))
}
const AREA = { 서울: '02', 경기: '031', 인천: '032', 강원: '033', 충남: '041', 대전: '042', 충북: '043', 세종: '044', 부산: '051', 울산: '052', 대구: '053', 경북: '054', 경남: '055', 전남: '061', 광주: '062', 전북: '063', 제주: '064' }
/** 보이는 전화: 지역 번호 없이 적힌 번호(455-7175)는 그 시도 번호를 붙이고, 번호가 아닌 값은 비운다. */
export function showTel(t, sido) {
  const d = String(t ?? '').replace(/\D/g, '')
  if (/^0\d{8,11}$/.test(d) || /^1[5-9]\d{6}$/.test(d)) return t
  return /^[2-9]\d{6,7}$/.test(d) && AREA[sido] ? `${AREA[sido]}-${t.trim()}` : ''
}
/** 보이는 이름: 앞에 붙은 법인·재단 이름과 괄호 표기를 뗀다('의료법인 플러스의료재단 단원병원' → '단원병원'). 떼고 나서 병원 이름 꼴이 아니면 그대로. */
export function showName(s) {
  const t = s.replace(/^\(?(?:의|재|학|사|복)\)\s*/, '').replace(/^(?:\(?(?:의료|재단|학교|사단|사회복지)법인\)?)\s*/, '').replace(/^[가-힣A-Za-z]*?(?:의료재단|복지재단|선교재단|유지재단|학원)\s*(?=[가-힣A-Za-z]{2,}(?:병원|의원|의료원|센터))/, '').trim()
  return /[가-힣A-Za-z]{2,}(?:병원|의원|의료원|센터)/.test(t) ? t : s
}
/** 이름 비교: 법인 표기·괄호·띄어쓰기를 뺀다. */
export const nameKey = (s) => String(s ?? '').replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/의료법인|재단법인|사단법인|학교법인|사회복지법인|의료재단|주식회사|부속|㈜/g, '').replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase()
export const phones = (s) => String(s ?? '').split(/[,/;\n]|\s{2,}/).map((p) => p.replace(/\D/g, '').replace(/^82/, '0')).filter((p) => p.length >= 8)
/** 우리 도로명 주소 → 영어 주소에서 찾을 모양: '달구벌대로 1035' → ['dalgubeoldaero', '1035'] */
export function roadKey(addr) {
  const m = /([가-힣A-Za-z0-9·]+(?:대로|로|길))(?:\s*(\d+)(번길|번가|가길|길))?\s*(\d+(?:-\d+)?)/.exec(String(addr).replace(/\([^)]*\)/g, ' '))
  if (!m) return null
  const road = placeText(m[1] + (m[2] ? `${m[2]}${m[3]}` : ''), 'en'); return [road.toLowerCase().replace(/[^a-z0-9]/g, ''), m[4]]
}
/** 영어 주소에 그 도로와 건물 번호가 붙어 있는지('1035, Dalgubeol-daero' 또는 'Teheran-ro 125') */
export function addressHas(en, key) {
  const parts = String(en).toLowerCase().replace(/(\d)\s*(beon-?gil|ga-?gil|gil)/g, '$1$2').split(/[,()]| {2,}/).map((s) => s.trim()).filter(Boolean)
  const flat = parts.map((p) => p.replace(/[^a-z0-9 -]/g, '')); const [road, no] = key
  for (let i = 0; i < flat.length; i++) { const one = flat[i]; const near = [one, `${one} ${flat[i + 1] ?? ''}`]
    for (const n of near) { const toks = n.split(/\s+/).filter(Boolean); const at = toks.indexOf(no); if (at < 0) continue
      const rest = [...toks.slice(0, at), ...toks.slice(at + 1)].join('').replace(/-/g, ''); if (rest.startsWith(road) || rest.endsWith(road)) return true } }
  return false
}
const LANG = { ENGLISH: 'en', CHINESE: 'zh', RUSSIAN: 'ru', JAPANESE: 'ja', MONGOLIAN: 'mn', VIETNAMESE: 'vi', ARABIC: 'ar' }
export const khidiLang = (v, etc) => LANG[v] ?? (v === 'ETC' && /thai/i.test(etc) ? 'th' : '')
/** 우리말로 적힌 언어·나라 → 언어 부호 */
const WORD = { vi: /베트남/, zh: /중국/, en: /영어|미국/, th: /태국/, mn: /몽골/, ru: /러시아/, ja: /일본|일어/, ar: /아랍|중동/ }
export const langsIn = (s) => Object.keys(WORD).filter((k) => WORD[k].test(String(s ?? '')))
/** '900','2000' → 분. 0·빈칸·이상한 값은 없음. */
export function minutes(v) { const n = Number(v); if (!Number.isInteger(n) || n <= 0 || n > 2400) return null; const m = Math.floor(n / 100) * 60 + (n % 100); return n % 100 > 59 ? null : m }
export function dayHours(a, b) { const s = minutes(a); const e = minutes(b); return s === null || e === null || e <= s ? null : [s, e] }
