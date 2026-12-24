// 한글 역·동네 이름을 로마자로 읽어 '로마자 (한글)'로 보인다(대표 2026-12-24 — 보는 사람은 대부분 베트남 사람).
// 국어의 로마자 표기법의 소리 규칙만 쓴다(AI 호출·저장 없음). 한글은 역 표지판·지도 앱에서 찾을 때 필요해 괄호로 남긴다.
import { krText } from './krTerms'

const INIT = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
const VOWEL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
const LAST = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
/** 다음 글자가 모음으로 시작할 때 받침이 넘어가는 소리. */
const LINK = ['', 'g', 'kk', 'ks', 'n', 'nj', 'n', 'd', 'r', 'lg', 'lm', 'lb', 'ls', 'lt', 'lp', 'r', 'm', 'b', 'ps', 's', 'ss', 'ng', 'j', 'ch', 'k', 't', 'p', '']
const NASAL: Record<string, string> = { k: 'ng', t: 'n', p: 'm' }

/** 이어 읽는 한글 한 덩어리 → 로마자(첫 글자 대문자). 종로 Jongno, 선릉 Seolleung, 왕십리 Wangsimni. */
export function romanWord(s: string): string {
  const syl = [...s].map((c) => { const n = c.charCodeAt(0) - 0xac00; return [Math.floor(n / 588), Math.floor(n / 28) % 21, n % 28] }); let out = ''; let head = ''
  syl.forEach(([i, v, f], k) => {
    out += (k ? head : INIT[i]) + VOWEL[v]; const next = syl[k + 1]; let last = LAST[f]
    if (next) {
      head = INIT[next[0]]
      if (next[0] === 11) { last = LINK[f] } // ㅇ
      else if (head === 'n' || head === 'm') { if (last === 'l' && head === 'n') head = 'l'; else last = NASAL[last] ?? last }
      else if (head === 'r') { if (last === 'n' || last === 'l') { last = 'l'; head = 'l' } else if (last) { last = NASAL[last] ?? last; head = 'n' } }
    }
    out += last
  })
  return out.charAt(0).toUpperCase() + out.slice(1)
}

const SIDO = '서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|제주'
/** 붙여 쓴 이름 안에서 띄어 읽는 흔한 말(정부과천청사 → Jeongbu Gwacheon Cheongsa). */
const SPLIT = /(정부|청사|시청|구청|신도시|터미널|입구|대학교|공항|로데오)/
const plain = (s: string) => s.split(SPLIT).filter(Boolean).map(romanWord).join(' ')

/** 주소 한 토막(띄어쓰기 사이) → 로마자. 행정구역·길 이름은 '-gu'·'-ro'처럼 줄로 잇는다. */
function token(s: string, lang: string): string {
  const vi = lang === 'vi'
  const sido = new RegExp(`^(${SIDO})(특별자치시|특별자치도|특별시|광역시|시|도)?$`).exec(s); if (sido) return krText(sido[1], lang)
  const floor = /^(\d+)층$/.exec(s); if (floor) return `${vi ? 'tầng' : 'floor'} ${floor[1]}`
  const room = /^(\d+)호$/.exec(s); if (room) return `${vi ? 'phòng' : 'room'} ${room[1]}`
  const bldg = /^([A-Za-z]|\d{3,4})동$/.exec(s); if (bldg) return `${vi ? 'tòa' : 'bldg'} ${bldg[1]}`
  const road = /^([가-힣]{2,}?)(대로|로|길)(?:(\d+)(번길|번가|가|길))?$/.exec(s)
  if (road) return `${plain(road[1])}-${romanWord(road[2]).toLowerCase()}${road[3] ? ` ${road[3]}${road[4] === '번길' ? 'beon-gil' : road[4] === '번가' ? 'beon-ga' : `-${romanWord(road[4]).toLowerCase()}`}` : ''}`
  const area = /^([가-힣]{2,}|[가-힣](?=[구동읍]))(\d*)(시|군|구|동|읍|면|리)$/.exec(s)
  if (area && !SPLIT.test(s)) return `${romanWord(area[1])}${area[2] ? ` ${area[2]}` : ''}-${romanWord(area[3]).toLowerCase()}`
  return s.replace(/[가-힣]+/g, plain)
}
const HANGUL = /[가-힣]/
const roman = (s: string, lang: string): string => {
  const st = /^([가-힣0-9]+)역$/.exec(s)
  if (st) { const n = st[1].replace(/[가-힣]+/g, plain); return lang === 'vi' ? `ga ${n}` : `${n} Station` }
  return s.split(/\s+/).map((x) => token(x, lang)).join(' ')
}

/** 화면에 보이는 지역·역·주소. 한국어 화면이거나 한글이 없으면 그대로. */
export function placeText(place: string, lang: string): string {
  const s = place.trim(); return lang === 'ko' || !HANGUL.test(s) ? place : `${roman(s, lang)} (${s})`
}
/** 제목에 붙는 짧은 지역: 번지까지 적힌 주소는 시·군·구까지만(자세한 주소는 근무지역 칸에 있음). */
export function placeShort(place: string, lang: string): string {
  if (lang === 'ko') return place
  const parts = place.trim().split(/\s+/); let end = -1; parts.forEach((x, i) => { if (/^[가-힣]{1,}(시|군|구)$/.test(x)) end = i })
  return placeText(end >= 0 && parts.length > end + 1 ? parts.slice(0, end + 1).join(' ') : place, lang)
}
