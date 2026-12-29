// 병원 찾기 자료 만들기: 공공데이터포털 파일(폴더) → public/data/hospitals/*.json. 분기마다 다시(심사평가원 자료가 분기 갱신).
// 1) node scripts/hospitals/fetch.mjs <폴더> 15051059 3050000 3077892 15043949 15048403 15020837 15142089 15152186 15152195  (data.go.kr이 열리는 곳에서)
// 2) 15051059.zip을 풀어 1·4·5번 CSV를 hira1.csv·hira4.csv·hira5.csv로 둔다  3) node scripts/hospitals/build.mjs <폴더> <기준 '2026.9'>
// 표시 근거: langs = 기관·구청 자료에 '언어'로 적힌 것만 / nations = 외국인환자 유치 등록 자료의 '대상 국가'(통역이 있다는 뜻이 아님) / reg = 유치 등록기관 목록에 있음.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { addressHas, dayHours, decode, khidiLang, langsIn, nameKey, parseCsv, phones, roadKey, showName, showTel } from './lib.mjs'
import { LINK, SAID } from './links.mjs'
const [, , dir, asOf = ''] = process.argv; const OUT = 'public/data/hospitals'
const rd = (f) => parseCsv(decode(readFileSync(`${dir}/${f}.csv`)))
const KINDS = ['상급종합', '종합병원', '병원', '의원', '치과병원', '치과의원', '한방병원', '한의원', '정신병원', '보건소', '보건의료원']
const SIDO = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']
const EN_SIDO = { SEOUL: '서울', BUSAN: '부산', DAEGU: '대구', INCHEON: '인천', GWANGJU: '광주', DAEJEON: '대전', ULSAN: '울산', SEJONG: '세종', GYEONGGI_DO: '경기', GANGWON_DO: '강원', CHUNGCHEONGBUK_DO: '충북', CHUNGCHEONGNAM_DO: '충남', JEOLLABUK_DO: '전북', JEOLLANAM_DO: '전남', GYEONGSANGBUK_DO: '경북', GYEONGSANGNAM_DO: '경남', JEJU_DO: '제주' }
// 화면에 보이지 않는 과(치과·한방의 세부 과, 검사만 하는 과)는 뺀다
const DEPTS = ['내과', '소아청소년과', '산부인과', '정형외과', '피부과', '이비인후과', '안과', '외과', '신경외과', '신경과', '비뇨의학과', '정신건강의학과', '재활의학과', '마취통증의학과', '가정의학과', '성형외과', '응급의학과', '치과', '한의원']

const list = []; const byKey = new Map()
for (const r of rd('hira1')) {
  const k = KINDS.indexOf(r['종별코드명']); if (k < 0) continue
  let s = r['시도코드명'].replace('세종시', '세종'); if (/^(전남광주|광주|전남)$/.test(s)) s = r['시군구코드명'].startsWith('광주') ? '광주' : '전남'
  const [, city = '', gu = ''] = /^\S+\s+(\S+[시군구])(?:\s+(\S+구)(?=\s))?/.exec(r['주소']) ?? []; const lat = Number(r['좌표(Y)']); const lng = Number(r['좌표(X)'])
  const h = { key: r['암호화요양기호'], name: r['요양기관명'].replace(/\s+/g, ' ').trim(), k, s, gu: s === '세종' ? '' : [city, gu].filter(Boolean).join(' '), addr: r['주소'].replace(/^\S+\s+/, '').replace(/-0(?=,)/, '').replace(/\s*,\s*(?=\()/, ' ').replace(/\s+/g, ' ').trim(), tel: r['전화번호'], lat: lat > 32 && lat < 40 ? lat : null, lng: lng > 123 && lng < 133 ? lng : null, spec: new Map(), langs: new Set(), nations: new Set(), reg: false, en: '', hours: null, er: 0, road: roadKey(r['주소']) }
  list.push(h); byKey.set(h.key, h)
}
for (const r of rd('hira5')) { const h = byKey.get(r['암호화요양기호']); if (h) h.spec.set(r['진료과목코드명'], Number(r['과목별 전문의수']) || 0) }
const DAY = ['월', '화', '수', '목', '금', '토', '일']
for (const r of rd('hira4')) { const h = byKey.get(r['암호화요양기호']); if (!h) continue
  const w = DAY.map((d) => dayHours(r[`진료시작시간_${d}요일`], r[`진료종료시간_${d}요일`]) ?? 0); if (w.some(Boolean)) h.hours = w
  h.er = r['응급실_야간_운영여부'] === 'Y' ? 1 : 0 }

// ── 외국어·외국인 환자 자료 붙이기(하나로 정해질 때만) ──
const tels = new Map(); const names = new Map()
for (const h of list) { for (const p of phones(h.tel)) tels.set(p, [...(tels.get(p) ?? []), h]); const n = `${h.s}|${nameKey(h.name)}`; names.set(n, [...(names.get(n) ?? []), h]) }
const log = { khidi: 0, miss: [], local: 0, reg: 0 }
const find = (s, name, tel, addr) => { const key = nameKey(name); let c = (names.get(`${s}|${key}`) ?? []); if (c.length > 1 && addr) { const r = roadKey(addr); if (r) c = c.filter((h) => h.road && h.road.join() === r.join()) }
  if (c.length === 1) return c[0]
  const t = phones(tel).flatMap((p) => tels.get(p) ?? []); const m = t.filter((h) => { const a = nameKey(h.name); return a.includes(key) || key.includes(a) }); return m.length === 1 ? m[0] : null }
const KIND_WORD = [[/dent/i, /치과/], [/korean med|oriental|haniwon/i, /한의|한방/], [/eye|ophthal|vision/i, /안과/], [/plastic|cosmetic/i, /성형/], [/derma|skin/i, /피부/]]
const want = {}; for (const r of rd('15152195')) if (r['사이트언어'] === 'EN') { const c = khidiLang(r['언어'], r['기타콘텐츠']); if (c) (want[r['자주찾는병원번호']] ??= new Set()).add(c) }
for (const p of rd('15152186')) {
  if (!/^\d+$/.test(p._0) || p['사이트언어'] !== 'EN' || !want[p._0] || p['지역'] === '' ) continue
  let h = null; const fix = LINK[p._0]
  if (fix === null) { log.miss.push(p['병원명']); continue }
  if (fix) { const c = list.filter((x) => x.s === fix[0] && nameKey(x.name).includes(nameKey(fix[1])) && (!fix[2] || x.gu.includes(fix[2]))); h = c.length === 1 ? c[0] : c.find((x) => nameKey(x.name) === nameKey(fix[1])) ?? null; if (!h) console.warn('표가 안 맞음', p._0, fix, c.map((x) => x.name)) }
  else {
    const s = EN_SIDO[p['지역']]; const at = list.filter((x) => x.road && (x.s === s || (s === '광주' && x.s === '전남')) && addressHas(`${p['주소1']}, ${p['주소2']}`, x.road))
    let c = phones(p['전화번호']).flatMap((t) => tels.get(t) ?? []); if (c.length > 1) c = c.filter((x) => at.includes(x))
    if (!c.length) { c = at; for (const [e, k] of KIND_WORD) if (e.test(p['병원명'])) { c = c.filter((x) => k.test(x.name)); break } }
    h = c.length === 1 ? c[0] : null
  }
  if (!h) { log.miss.push(`${p._0} ${p['병원명']}`); continue }
  log.khidi++; want[p._0].forEach((l) => h.langs.add(l)); if (!h.en) h.en = p['병원명'].replace(/\s*\(.*$/, '').trim()
}
const local = (f, s, name, addr, tel, what, val) => { for (const r of rd(f)) { const v = langsIn(r[val]); if (!v.length) continue; const h = find(s, r[name], r[tel], r[addr]); if (h) { log.local++; v.forEach((l) => h[what].add(l)) } } }
local('3077892', '서울', '명칭', '주소', '전화번호', 'langs', '외국어')
for (const [s, name, gu, ls] of SAID) { const c = list.filter((h) => h.s === s && h.gu === gu && h.name === name); if (c.length !== 1) throw new Error(`SAID ${name}: ${c.length}곳`); ls.split(' ').forEach((l) => c[0].langs.add(l)) }
local('15142089', '서울', '상호', '주소', '연락처', 'nations', '유치대상국가')
local('15048403', '인천', '상호', '주소', '연락처', 'nations', '유치대상국가')
local('15043949', '광주', '기관명', '소재지도로명주소', '-', 'nations', '유치목표국가')
local('15020837', '대전', '의료기관명', '-', '-', 'nations', '유치대상국가')
for (const r of rd('3050000')) { if (r['기관구분'] === '유치사업자' || r['상태'] !== '유지') continue
  const s = r['지역']; const c = (/전남|광주/.test(s) ? ['광주', '전남'] : [s]).flatMap((x) => names.get(`${x}|${nameKey(r['상호명'])}`) ?? []); if (c.length === 1) { c[0].reg = true; log.reg++ } }

// ── 진료과 ── 전문의가 있는 과 먼저. 전문의가 하나도 없는 의원은 신고한 과(최대 3개)
const deptsOf = (h) => {
  if (h.k === 4 || h.k === 5) return [17]; if (h.k === 6 || h.k === 7) return [18]
  const inName = DEPTS.map((d, i) => (i < 17 && h.name.includes(d === '정신건강의학과' ? '정신' : d === '소아청소년과' ? '소아' : d) ? i : -1)).filter((i) => i >= 0 && !(DEPTS[i] === '외과' && /정형외과|신경외과|성형외과|흉부외과/.test(h.name) && !/(^|[^형경부])외과/.test(h.name)))
  const has = [...h.spec].filter(([d, n]) => n > 0 && DEPTS.includes(d)).sort((a, b) => b[1] - a[1]).map(([d]) => DEPTS.indexOf(d)); if ((h.spec.get('치과') ?? 0) > 0 || (h.k < 3 && ['구강악안면외과', '치과보존과', '치주과'].some((d) => (h.spec.get(d) ?? 0) > 0))) has.push(17)
  const said = has.length || inName.length ? [] : [...h.spec.keys()].map((d) => DEPTS.indexOf(d)).filter((i) => i >= 0).sort((a, b) => a - b).slice(0, 3)
  return [...new Set([...inName, ...has, ...said])]
}
// ── 쓰기 ── 줄 = [이름, 영어 이름, 종류, 시군구 번호, 주소, 전화, 위도, 경도, 진료과[], 시간 번호(0 = 모름), 밤 응급실, 언어, 대상 국가, 등록]
const LANGS = ['vi', 'zh', 'en', 'th', 'mn', 'ru', 'ja', 'ar']; const sortL = (s) => LANGS.filter((l) => s.has(l)).join(' ')
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true })
const pack = (rows) => { const gus = ['']; const hours = [0]; const hi = new Map(); const at = (a, v) => { let i = a.indexOf(v); if (i < 0) i = a.push(v) - 1; return i }
  const out = rows.map((h) => { let t = 0; if (h.hours) { const j = JSON.stringify(h.hours); t = hi.get(j) ?? 0; if (!t) { t = hours.push(h.hours) - 1; hi.set(j, t) } }
    const row = [showName(h.name), h.en, h.k, at(gus, `${h.s}|${h.gu}`), h.addr, showTel(h.tel, h.s), h.lat && +h.lat.toFixed(5), h.lng && +h.lng.toFixed(5), deptsOf(h), t, h.er, sortL(h.langs), sortL(h.nations), h.reg ? 1 : 0]; return row })
  return `{"gus":${JSON.stringify(gus)},"hours":[\n${hours.map((x) => JSON.stringify(x)).join(',\n')}\n],"rows":[\n${out.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n` }
// 병원 한 곳이 한 줄, 파일 하나는 60KB 아래 — PR에서 내용을 읽을 수 있고(승인 판정기는 내용을 못 받으면 멈춘다) 갱신 때 바뀐 줄만 보인다. 돌려주는 값 = 조각 수
const write = (name, rows) => { let n = 0; for (let i = 0; i < rows.length;) { let k = Math.min(400, rows.length - i); let s = pack(rows.slice(i, i + k)); while (Buffer.byteLength(s) > 60000) { k = Math.floor(k * 0.85); s = pack(rows.slice(i, i + k)) } writeFileSync(`${OUT}/${name}-${n++}.json`, s); i += k } return n }
const rank = (h) => (h.langs.size ? 0 : h.nations.size ? 1 : h.reg ? 2 : 3); list.sort((a, b) => rank(a) - rank(b) || a.k - b.k || a.name.localeCompare(b.name, 'ko'))
const intl = list.filter((h) => rank(h) < 3); const intlFiles = write('intl', intl)
const regions = SIDO.map((s, i) => { const rows = list.filter((h) => h.s === s); const f = write(`r${i}`, rows); const g = {}; for (const h of rows) if (h.lat && h.lng) { const x = (g[h.gu] ??= [0, 0, 0]); x[0]++; x[1] += h.lat; x[2] += h.lng }
  return { s, n: rows.length, f, gu: Object.entries(g).sort((a, b) => b[1][0] - a[1][0]).map(([n, [c, a, b]]) => [n, c, +(a / c).toFixed(3), +(b / c).toFixed(3)]) } })
writeFileSync(`${OUT}/index.json`, JSON.stringify({ asOf, total: list.length, intl: intl.length, intlFiles, regions }))
console.log({ total: list.length, langs: list.filter((h) => h.langs.size).length, vi: list.filter((h) => h.langs.has('vi')).length, nations: list.filter((h) => h.nations.size).length, viNation: list.filter((h) => h.nations.has('vi')).length, hours: list.filter((h) => h.hours).length, ...log, miss: log.miss.length }); console.log(log.miss.join('\n'))
