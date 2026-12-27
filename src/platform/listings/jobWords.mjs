// 일자리 화면의 정해진 말(급여·지역·직종·역 이름)을 화면 언어로 바꾸는 규칙 한 곳. 화면(krTerms.ts·placeName.ts·factsView.ts)과 서버(api/hero-jobs.js)가 같이 쓴다.

// 공공 공고(고용24)에 늘 같은 글자로 나오는 값(급여 단위·근무요일·고용형태·사회보험·전형방법·지역)을 화면 언어로 보여 준다.
// 정해진 말만 바꾸는 표시용 표다(AI 호출·저장 없음). 한 조각이라도 모르는 말이면 전체를 원문 그대로 둔다 — 지어내지 않음.

const TERMS = {
  서울: ['Seoul', 'Seoul'], 부산: ['Busan', 'Busan'], 대구: ['Daegu', 'Daegu'], 인천: ['Incheon', 'Incheon'], 광주: ['Gwangju', 'Gwangju'], 대전: ['Daejeon', 'Daejeon'],
  울산: ['Ulsan', 'Ulsan'], 세종: ['Sejong', 'Sejong'], 경기: ['Gyeonggi', 'Gyeonggi'], 강원: ['Gangwon', 'Gangwon'], 충북: ['Chungbuk', 'Chungbuk'], 충남: ['Chungnam', 'Chungnam'],
  전북: ['Jeonbuk', 'Jeonbuk'], 전남: ['Jeonnam', 'Jeonnam'], 경북: ['Gyeongbuk', 'Gyeongbuk'], 경남: ['Gyeongnam', 'Gyeongnam'], 제주: ['Jeju', 'Jeju'],
  '기간의 정함이 없는 근로계약': ['Hợp đồng không xác định thời hạn', 'Permanent contract'], '기간의 정함이 있는 근로계약': ['Hợp đồng có thời hạn', 'Fixed-term contract'],
  '기간의 정함이 없는 근로계약(시간(선택)제)': ['Bán thời gian, không xác định thời hạn', 'Part-time, permanent'], '기간의 정함이 있는 근로계약(시간(선택)제)': ['Bán thời gian, có thời hạn', 'Part-time, fixed-term'],
  국민연금: ['Hưu trí', 'National pension'], 고용보험: ['Bảo hiểm thất nghiệp', 'Employment insurance'], 산재보험: ['Bảo hiểm tai nạn lao động', 'Industrial accident insurance'], 건강보험: ['Bảo hiểm y tế', 'Health insurance'],
  '급여 협의': ['Lương thỏa thuận', 'Negotiable'], 최저임금: ['Lương cơ bản (tối thiểu)', 'Minimum wage'],
  서류: ['Hồ sơ', 'Documents'], 면접: ['Phỏng vấn', 'Interview'], 채용시까지: ['Đến khi tuyển đủ', 'Until filled'], 차량소지자: ['Có xe riêng', 'Own vehicle'], 운전면허증: ['Có bằng lái xe', "Driver's license"],
}
const UNIT = { 시급: ['Lương giờ', 'Hourly'], 일급: ['Lương ngày', 'Daily'], 일당: ['Lương ngày', 'Daily'], 월급: ['Lương tháng', 'Monthly'], 연봉: ['Lương năm', 'Yearly'] }
const AMT = '(\\d[\\d,]*(?:\\.\\d+)?)\\s*(만)?\\s*원'
const PAY = new RegExp(`^(시급|일급|일당|월급|연봉)\\s*${AMT}(?:\\s*~\\s*${AMT})?\\s*(이상)?$`)

/** 화면 언어(vi·en)로 바꾼 글자. 한국어 화면이거나 모르는 말이면 원문 그대로. */
export function krText(text, language) {
  const s = text.trim(); if ((language !== 'vi' && language !== 'en') || !s) return text
  const i = language === 'vi' ? 0 : 1
  const p = PAY.exec(s)
  if (p) {
    const won = (n, man) => new Intl.NumberFormat(language).format(Number(n.replace(/,/g, '')) * (man ? 10000 : 1))
    const lo = won(p[2], p[3]); const hi = p[4] ? won(p[4], p[5]) : ''
    return `${UNIT[p[1]][i]} ${p[6] ? (i ? 'from ' : 'từ ') : ''}${lo}${hi && hi !== lo ? ` ~ ${hi}` : ''} won`
  }
  const d = /^주\s*(\d)\s*일(?:\s*근무)?$/.exec(s); if (d) return i ? `${d[1]} days/week` : `${d[1]} ngày/tuần`
  const n = /^(\d+)\s*명$/.exec(s); if (n) return i ? n[1] : `${n[1]} người`
  if (TERMS[s]) return TERMS[s][i]
  const parts = s.split(/\s*,\s*/); return parts.length > 1 && parts.every((x) => TERMS[x]) ? parts.map((x) => TERMS[x][i]).join(', ') : text
}

// 한글 역·동네 이름을 로마자로 읽어 '로마자 (한글)'로 보인다(대표 2026-12-24 — 보는 사람은 대부분 베트남 사람).
// 국어의 로마자 표기법의 소리 규칙만 쓴다(AI 호출·저장 없음). 한글은 역 표지판·지도 앱에서 찾을 때 필요해 괄호로 남긴다.

const INIT = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h']
const VOWEL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i']
const LAST = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't']
/** 다음 글자가 모음으로 시작할 때 받침이 넘어가는 소리. */
const LINK = ['', 'g', 'kk', 'ks', 'n', 'nj', 'n', 'd', 'r', 'lg', 'lm', 'lb', 'ls', 'lt', 'lp', 'r', 'm', 'b', 'ps', 's', 'ss', 'ng', 'j', 'ch', 'k', 't', 'p', '']
const NASAL = { k: 'ng', t: 'n', p: 'm' }

/** 이어 읽는 한글 한 덩어리 → 로마자(첫 글자 대문자). 종로 Jongno, 선릉 Seolleung, 왕십리 Wangsimni. */
export function romanWord(s) {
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
const plain = (s) => s.split(SPLIT).filter(Boolean).map(romanWord).join(' ')

/** 주소 한 토막(띄어쓰기 사이) → 로마자. 행정구역·길 이름은 '-gu'·'-ro'처럼 줄로 잇는다. */
function token(s, lang) {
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
const roman = (s, lang) => {
  const st = /^([가-힣0-9]+)역$/.exec(s)
  if (st) { const n = st[1].replace(/[가-힣]+/g, plain); return lang === 'vi' ? `ga ${n}` : `${n} Station` }
  return s.split(/\s+/).map((x) => token(x, lang)).join(' ')
}

/** 화면에 보이는 지역·역·주소. 한국어 화면이거나 한글이 없으면 그대로. */
export function placeText(place, lang) {
  const s = place.trim(); return lang === 'ko' || !HANGUL.test(s) ? place : `${roman(s, lang)} (${s})`
}
/** 제목에 붙는 짧은 지역: 번지까지 적힌 주소는 시·군·구까지만(자세한 주소는 근무지역 칸에 있음). */
export function placeShort(place, lang) {
  if (lang === 'ko') return place
  const parts = place.trim().split(/\s+/); let end = -1; parts.forEach((x, i) => { if (/^[가-힣]{1,}(시|군|구)$/.test(x)) end = i })
  return placeText(end >= 0 && parts.length > end + 1 ? parts.slice(0, end + 1).join(' ') : place, lang)
}

/** 직종 이름: [베트남어(제목에 저장되는 글자 — jobi-app korea_fb_survey.JOB_KINDS와 같음), 영어]. 열쇠가 한국어 이름. */
export const KIND_NAMES = {
  홀서빙: ['Phục vụ quán ăn', 'Restaurant server'], '주방 조리': ['Làm bếp', 'Cook'], '주방 보조': ['Phụ bếp, rửa bát', 'Kitchen helper'], '카페 음료': ['Nhân viên quán cà phê', 'Café staff'],
  '매장 직원': ['Nhân viên cửa hàng', 'Shop staff'], '공장 생산': ['Công nhân nhà máy', 'Factory worker'], '물류 창고': ['Kho hàng, bốc xếp', 'Warehouse'], 청소: ['Dọn dẹp, vệ sinh', 'Cleaning'],
  '호텔 객실 청소': ['Dọn phòng khách sạn', 'Hotel housekeeping'], 농장: ['Làm nông trại', 'Farm work'], 수산: ['Thủy sản', 'Fishery'], 건설: ['Xây dựng', 'Construction'], 용접: ['Thợ hàn', 'Welder'],
  '미용 네일': ['Làm tóc, nail', 'Hair & nails'], 배달: ['Giao hàng', 'Delivery'], 사무: ['Nhân viên văn phòng', 'Office'], '통역 번역': ['Phiên dịch, biên dịch', 'Interpreter'],
  '식당 직원': ['Nhân viên quán ăn', 'Restaurant staff'], '직원 모집': ['Tuyển nhân viên', 'Staff wanted'],
}
/** 방 종류 이름: 모임 글에서 받은 방의 제목('Phòng one-room – 화곡역') 앞부분(jobi-app korea_fb_survey.ROOM_KINDS와 같음). */
export const ROOM_NAMES = { 원룸: ['Phòng one-room', 'Studio'], 투룸: ['Nhà hai phòng trở lên', 'Two or more rooms'], 고시원: ['Phòng gosiwon', 'Gosiwon room'], '같이 살 사람 구함': ['Tìm người ở ghép', 'Roommate wanted'], '방 있음': ['Phòng cho thuê', 'Room for rent'] }
const pick = (lang) => (lang === 'vi' ? 0 : lang === 'en' ? 1 : -1)
export const kindName = (kind, lang) => { const i = pick(lang); return i < 0 ? kind : (KIND_NAMES[kind] ?? ROOM_NAMES[kind])?.[i] ?? kind }

/** 이 글을 화면 언어로 번역해야 하는지(목록 제목·상세 자동 번역·서버가 같이 씀). 한국어 화면: 한글보다 다른 글자가 많은 글. 그 밖의 화면: 한글이 있는 글, 영어 화면은 베트남어 글도. */
const VI_LETTER = /[ăâđêôơư\u1ea0-\u1ef9]|[àáãèéìíòóõùúýĩũ]/i
export function needsTranslation(text, lang) {
  const s = String(text ?? '').normalize('NFC').replace(/https?:\/\/\S+/g, ' '); const ko = (s.match(/[가-힣]/g) ?? []).length
  if (lang === 'ko') return (s.match(/[A-Za-z\u00C0-\u1EF9]/g) ?? []).length > Math.max(ko, 1) && (ko === 0 || VI_LETTER.test(s))
  return ko > 0 || (lang === 'en' && VI_LETTER.test(s))
}

/** 목록에 보이는 글 가운데 번역할 수 있는 것: 제목, 생활 글의 사람이 적은 칸(물건 상태·가게 분류). */
export function cardWords(row) {
  const a = row.kind && row.kind !== 'job' ? row.attrs ?? {} : {}
  return [row.title, a.condition, a.category].map((s) => (typeof s === 'string' ? s.trim() : '')).filter(Boolean)
}
