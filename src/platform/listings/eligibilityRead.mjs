// 서버(등록 입구 api/_lib/ingest.js)와 화면(구직자 비자 칸)이 같이 쓰는 순수 모듈 — 브라우저·Node 어느 쪽 기능도 쓰지 않는다.
// 채용 대상 조건 판독(공통): 원문에 '적힌' 국적·외국인·비자 조건만 읽는다. 적히지 않은 조건은 추정하지 않는다(빈 결과 = 일반 공고).
// 결과 { level, visas, eps, lang_vi, evidence } — level: 'korean_only'(한국 국적·내국인만) / 'vietnamese'(베트남인 채용 — 사람·국적) / 'foreigner'(외국인 가능) / ''(미기재)
// lang_vi: 베트남어 능력 요구·우대(언어 조건). 베트남인 채용과 다르다 — 한국인 통역 등도 해당될 수 있어 국적 조건으로 읽지 않는다.
// visas: 원문에 적힌 체류 자격(E-9 모양으로 맞춤), eps: '고용허가제' 외국인 채용이 적힘, evidence: 근거가 된 원문 줄(그대로).
const KOREAN_ONLY = /내국인\s*(?:만|에\s*한[함정]|한정)|(?:한국|대한민국)\s*국적\s*(?:자|소지자|보유자)?\s*(?:만|필수|한정|에\s*한[함정]|필요)|외국인\s*(?:은\s*|채용\s*|지원\s*|고용\s*)?(?:불가|안\s*됨|제외)|người\s*nước\s*ngoài\s*không/i
const VIETNAMESE = /베트남\s*(?:인|국적|출신|사람|근로자|여성|남성|동포|교민)(?!\s*(?:고객|바이어|거래처|법인|공장|현지|지사|출장))|người\s*việt/i
const VI_LANG = /베트남어|tiếng\s*việt/i
const FOREIGNER = /외국인\s*(?:근로자\s*|직원\s*)?(?:도\s*)?(?:채용|고용|가능|우대|환영|지원\s*가능|ok)|고용허가제\s*대상\s*외국인|외국\s*국적\s*(?:동포|자)?\s*(?:도\s*)?(?:가능|우대|채용|환영)|다문화\s*(?:가정|가족)?\s*(?:가능|우대|환영|채용)|결혼\s*이민자?\s*(?:도\s*)?(?:가능|우대|환영|채용)|이주\s*(?:여성|민|노동자)\s*(?:도\s*)?(?:가능|우대|환영|채용)|người\s*nước\s*ngoài/i
const EPS = /고용허가제[^\n]*외국인/
// 체류 자격: 'E-9'처럼 붙임표가 있거나, 같은 줄에 비자·체류·자격 낱말이 있을 때만(층수·호수·제품 번호를 비자로 읽지 않음)
const VISA = /(?<![A-Za-z0-9])([EFDH])\s*-?\s*(\d{1,2})(?:-\d{1,2})?(?![0-9])/gi
const VISA_OK = new Set(['E-7', 'E-8', 'E-9', 'E-10', 'H-2', 'F-2', 'F-4', 'F-5', 'F-6', 'D-2', 'D-4', 'D-10'])
const VISA_WORD = /비자|체류|자격|visa|thị\s*thực/i

/** 한 글에서 체류 자격 목록(중복 없음, 적힌 순서). 화면(구직자 비자 칸)과 같은 규칙으로 쓰려고 따로 내보낸다. */
export function readVisas(text) {
  const out = []
  for (const line of String(text ?? '').split('\n')) {
    for (const m of line.matchAll(VISA)) {
      const code = `${m[1].toUpperCase()}-${m[2]}`
      const next = line.slice(m.index + m[0].length).trimStart()
      // 붙임표 모양이어도 뒤에 호·층·동·번이 붙으면 건물·방 번호(F-2호)라 비자가 아니다
      if (!VISA_OK.has(code) || /^[호층동번]/.test(next) || (!/-/.test(m[0]) && !VISA_WORD.test(line))) continue
      if (!out.includes(code)) out.push(code)
    }
  }
  return out
}

/** 원문 → 채용 대상 조건. 아무것도 적히지 않았으면 null(일반 공고). */
export function readEligibility(text) {
  const lines = String(text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
  const hit = (re) => lines.find((l) => re.test(l)) ?? ''
  const ko = hit(KOREAN_ONLY), vi = hit(VIETNAMESE), fo = hit(FOREIGNER), eps = hit(EPS), lang = hit(VI_LANG)
  const visas = readVisas(text)
  const level = ko ? 'korean_only' : vi ? 'vietnamese' : fo || eps ? 'foreigner' : ''
  if (!level && !visas.length && !lang) return null
  const evidence = [...new Set([ko, vi, fo, eps, lang, ...visas.map((v) => lines.find((l) => l.toUpperCase().replace(/\s+/g, '').includes(v)) ?? '')].filter(Boolean))].slice(0, 3).map((l) => l.slice(0, 120))
  return { level, visas, eps: !!eps && !ko, lang_vi: !!lang, evidence }
}
