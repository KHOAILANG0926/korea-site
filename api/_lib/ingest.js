// 수집 데이터 → 등록물(listings) 변환. 모든 출처(페이스북·공공 API 등)가 같은 모양으로 들어와 한 곳에서 판정한다.
// 들어오는 항목: { source, source_id, text, title?, kind?, company?, region?, price?, job?(모집 직종), facts?(커뮤니티 일자리의 정해진 칸 — facts.js), contact?, photos?(중고·방 사진 주소 — used.js), room?(방 칸 — room.js), posted_on?, condition?(중고 상태), facebook?(번호 없는 Facebook 글의 글쓴이 회원 번호, 숫자만), country?, deadline?(YYYY-MM-DD), status?('closed' = 출처에서 마감·삭제됨) }
// 원문 주소(URL)는 받지도 저장하지도 않는다(사용자에게 경쟁 사이트 연결 금지). 내부 확인·갱신용으로 출처 이름과 글 번호(링크 아님)는 attrs에 보존한다.
import { postedOn } from './stale.js'
import { createHash } from 'node:crypto'
import { readPost } from './read.js'
import { applyWay, sourceDef } from './sources.js'
import { photoUrls } from './used.js'
import { cleanRoom, roomPrice } from './room.js'
import { cleanFacts, isPart, payText } from './facts.js'
import { readEligibility } from '../../src/platform/listings/eligibilityRead.mjs' // 화면과 같은 판독 규칙(한 곳)

const KINDS = ['job', 'room', 'used', 'shop']
const PHONE = /(?:\+?82[\s-]?)?0?1[0-9][\s.-]?\d{3,4}[\s.-]?\d{4}|0\d{1,2}[\s.-]?\d{3,4}[\s.-]?\d{4}|\+?84[\s.-]?\d[\d\s.-]{7,10}/
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
const ZALO = /zalo|카카오톡|kakao/i

export const sourceKey = (source, sourceId) => createHash('sha256').update(`${source}:${sourceId}`).digest('hex').slice(0, 32)

/** 출처가 달라도 같은 글을 알아보는 내용 열쇠: 대표 연락처 + 회사 + 근무지역 + 제목 앞부분(글자·숫자만).
 *  같은 담당자가 여러 근무지·직종을 모집할 수 있으므로, 회사와 지역을 둘 다 모르면 열쇠를 만들지 않는다(중복을 놓치는 쪽이 서로 다른 공고를 합치는 쪽보다 안전). */
export function contentKey(title, text, company = '', region = '') {
  const m = PHONE.exec(text) ?? EMAIL.exec(text)
  const norm = (v) => String(v).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  if (!m || !norm(company) || !norm(region)) return ''
  const c = m[0].toLowerCase().replace(/[^0-9a-z@.]/g, '')
  const t = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 30)
  return createHash('sha256').update(`${c}|${norm(company)}|${norm(region)}|${t}`).digest('hex').slice(0, 32)
}

// 접수 마감일: 항목의 deadline 칸 → 원문의 '마감일: 2026.12.26' / 'Hạn nộp hồ sơ: 26/12/2026'. 그날 끝(한국 시각)까지 게시한다.
const DEADLINE_KO = /마감\s*(?:일|기한)?\s*[:：]?\s*(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/
const DEADLINE_VI = /hạn\s*(?:chót\s*)?(?:nộp\s*(?:hồ\s*sơ)?)?\s*[:：]?\s*(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{4})/i
const ymdEnd = (y, m, d) => {
  const t = new Date(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T23:59:59+09:00`)
  const c = new Date(Date.UTC(+y, +m - 1, +d)) // 없는 날짜(2월 30일 등)는 다음 달로 넘어가므로 월·일이 그대로인지 본다
  return Number.isNaN(t.getTime()) || c.getUTCMonth() !== +m - 1 || c.getUTCDate() !== +d ? '' : t.toISOString()
}
/** 마감일(ISO, 그날 끝 한국 시각). 못 읽으면 '' → 마감일 없음(만들지 않음). */
export function readDeadline(raw, text) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(raw?.deadline ?? '').trim())
  if (d) return ymdEnd(d[1], d[2], d[3])
  const k = DEADLINE_KO.exec(text); if (k) return ymdEnd(k[1], k[2], k[3])
  const v = DEADLINE_VI.exec(text); if (v) return ymdEnd(v[3], v[2], v[1])
  return ''
}

// 원문 모집 기간 글자: 날짜로 못 읽은 마감 칸('채용시까지'·'충원시까지' 등)은 상시로 바꾸지 않고 원문 글자 그대로 보존해 보여 준다.
const PERIOD = /^\s*(?:접수\s*마감\s*일?|마감\s*(?:일|기한)|모집\s*기간|접수\s*기간|hạn\s*(?:chót\s*)?(?:nộp\s*(?:hồ\s*sơ)?|tuyển(?:\s*dụng)?))\s*[:：]\s*(.+)$/im
/** 원문 마감 칸의 글자(날짜가 아닌 모집 조건). 없으면 ''. */
export function readPeriodText(text) {
  const m = PERIOD.exec(text); return m ? m[1].trim().slice(0, 40) : ''
}

// 상시 채용: 원문(또는 항목 deadline 칸 'always')이 상시라고 적은 것만. 아무 말도 없으면 '마감일 미기재'로 남긴다(상시로 추정하지 않음).
// '채용시까지·충원시까지'는 상시가 아니다(충원되면 끝나는 조건) — 원문 글자(period_text)로만 보존.
const ALWAYS_KO = /상시\s*(?:채용|모집)/
const ALWAYS_VI = /tuyển\s*(?:dụng\s*)?(?:thường\s*xuyên|liên\s*tục)/i
export function readAlwaysOpen(raw, text) {
  return String(raw?.deadline ?? '').trim().toLowerCase() === 'always' || ALWAYS_KO.test(text) || ALWAYS_VI.test(text)
}

const PHONE_BUTTON = /0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/ // 상세의 전화 단추가 되는 번호(jobInfo.ts phoneOf와 같은 모양)
/** 한 항목을 등록물로 바꾼다. 못 쓰면 { skip: 이유 }. */
export function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return { skip: 'bad_item' }
  const source = String(raw.source ?? '').trim().toLowerCase(); const sourceId = String(raw.source_id ?? '').trim()
  if (!/^[a-z0-9_-]{2,30}$/.test(source) || !sourceId || sourceId.length > 200) return { skip: 'bad_source' }
  // 출처에서 마감·삭제된 글: 새로 등록하지 않고, 이미 등록된 글이면 입구가 마감 처리한다(원문 내용 검사 없이 열쇠만).
  if (String(raw.status ?? '').trim().toLowerCase() === 'closed') return { closed: sourceKey(source, sourceId) }
  const text = String(raw.text ?? '').replace(/\r/g, '').trim()
  if (text.length < 10) return { skip: 'too_short' }
  const kind = raw.kind ?? 'job'
  if (!KINDS.includes(kind)) return { skip: 'bad_kind' }
  // 지원 연락처가 없으면 등록하지 않는다(JOBI 공개 기준과 같음: 전화·이메일·메신저 중 하나).
  const contact = String(raw.contact ?? '').trim()
  // 번호가 없는 Facebook 일자리·중고 물건은 글쓴이에게 메시지로 연락한다(대표 2026-12-26). 글 주소가 아니라 회원 번호만 받는다.
  const goods = kind === 'used' || kind === 'room' // 개인 물건·방: 회사·마감을 글에서 읽지 않는다(값은 보낸 칸만)
  const room = kind === 'room' ? cleanRoom(raw.room) : null
  const said = goods ? contact : `${contact}\n${text}` // 중고는 화면 단추가 되는 연락처 칸의 번호만 본다(본문에만 있는 번호는 단추가 안 되므로 글쓴이 Facebook을 지우지 않는다)
  const fb = source === 'facebook' && (kind === 'job' || goods) && /^\d{5,20}$/.test(String(raw.facebook ?? '')) && !PHONE.test(said) ? String(raw.facebook) : ''
  if (!(fb || PHONE.test(`${contact}\n${text}`) || EMAIL.test(`${contact}\n${text}`) || (contact && ZALO.test(contact)))) return { skip: 'no_contact' }
  const firstLine = text.split('\n').map((s) => s.trim()).find(Boolean) ?? ''
  if (goods && !(PHONE_BUTTON.test(contact) || fb)) return { skip: 'no_contact' }
  const title = String(raw.title ?? firstLine).replace(/\s+/g, ' ').trim().slice(0, 120)
  if (!title) return { skip: 'no_title' }
  const description = (contact && !text.includes(contact) ? `${text}\n\n${contact}` : text).slice(0, 4000)
  const read = goods ? { company: '', address: '', price: '', job: '' } : readPost(text)
  const company = String(raw.company ?? '').trim().slice(0, 80) || read.company
  const address = kind === 'used' ? '' : String(raw.address ?? '').trim().slice(0, 200) || read.address
  const facts = kind === 'job' && sourceDef(source)?.type === 'community' ? cleanFacts(raw.facts) : null // 정해진 칸(있으면 급여 글도 이 칸으로 — 원문 표기 '11k'는 상세의 원문에 그대로)
  const priceText = room ? roomPrice(room) : facts ? payText(facts.pay) : String(raw.price ?? '').trim().slice(0, 60) || read.price
  const regionText = String(raw.region ?? '').trim().slice(0, 60)
  const jobText = String(raw.job ?? '').trim().slice(0, 80) || read.job
  const deadline = goods ? '' : readDeadline(facts?.end ? { deadline: facts.end } : raw, text) // 기간이 적힌 단기 자리는 끝나는 날까지만 게시
  const periodText = deadline || goods ? '' : readPeriodText(text)
  const elig = goods ? null : readEligibility(text) // 원문에 적힌 국적·외국인·비자 조건만(없으면 일반 공고) — 노출 순서·표시에 쓴다
  if (deadline && Date.parse(deadline) <= Date.now()) return { skip: 'expired' } // 이미 마감된 공고는 등록하지 않는다
  // 한국에 있는 베트남 사람 대상(대표 2026-12-20): 공공 기관 공고(고용24 등, 모든 구직자 대상)는 원문에 베트남인·베트남어·외국인·고용허가제·비자 조건이 적힌 일자리만 등록. 일반 공고·한국 국적 필요 공고는 받지 않는다.
  if (kind === 'job' && sourceDef(source)?.type === 'official' && (!elig || elig.level === 'korean_only')) return { skip: elig ? 'korean_only' : 'no_foreign_target' }
  return {
    key: sourceKey(source, sourceId),
    row: {
      kind, title, description,
      price: priceText, address,
      city: regionText,
      // 원문 마감일 → 그 날짜, 원문이 상시라고 하면 상시 채용, 둘 다 없으면 마감일 미기재(비워 둠). 마감일이 적혀 있으면 마감일이 먼저.
      // 여러 줄을 한 번에 넣을 때 줄마다 칸이 같아야 하므로(PostgREST) 두 칸을 항상 적는다.
      expires_at: deadline || null, always_open: !goods && !deadline && readAlwaysOpen(raw, text),
      image_url: null, // 중고 사진은 등록 직전에 옮겨 채운다(칸은 항상 있어야 함)
      lat: null, lng: null, // 위치 확인이 된 줄만 채운다 — 칸은 항상 있어야 묶음 등록이 거부되지 않는다(2026-12-14 운영 수집 20건 502)
      country: String(raw.country ?? 'KR').trim().slice(0, 2).toUpperCase(),
      // 수집 당시 원문(description)과 추출 결과(extracted)를 따로 남긴다 — 나중에 판독 오류가 났을 때 어느 단계인지 가릴 수 있게.
      // 수집원 종류·지원 방식(sources.js 목록), 원문 지문(raw_hash — 다시 수집됐을 때 원문이 바뀌었는지 가림)
      attrs: { source, source_id: sourceId, source_key: sourceKey(source, sourceId), source_type: sourceDef(source)?.type ?? 'unknown', apply: applyWay(contact, text, fb), ...(fb ? { fb } : {}), raw_hash: createHash('sha256').update(text).digest('hex').slice(0, 32), collected_at: new Date().toISOString(), content_key: contentKey(title, `${contact}\n${text}`, company, regionText || address), extracted: { title, company, region: regionText, address, price: priceText, job: jobText, contact: contact.slice(0, 60) }, ...(company ? { company } : {}), ...((facts || goods) && postedOn(raw.posted_on) ? { posted_on: postedOn(raw.posted_on) } : {}), ...(goods && String(raw.condition ?? '').trim() ? { condition: String(raw.condition).trim().slice(0, 60) } : {}), ...(room ?? {}), ...(facts ? { facts, ...(isPart(facts, text) ? { employ: 'part' } : {}) } : {}), ...(periodText ? { period_text: periodText } : {}), ...(elig ? { eligibility: elig } : {}), ...(elig?.visas.length ? { visa: elig.visas.join(', ') } : {}) },
    },
    ...(goods ? { photos: photoUrls(raw.photos) } : {}),
  }
}

/** 한 번에 받는 묶음 처리: 변환 → 묶음 안 중복 제거. 결과 = { rows, photos: 글 열쇠 → 옮길 사진 주소, skipped: {이유: 건수}, closed: [출처에서 마감된 글 열쇠] } */
export function planBatch(items) {
  const rows = []; const photos = new Map(); const skipped = {}; const seen = new Set(); const closed = []
  for (const it of items) {
    const r = normalizeItem(it)
    if (r.closed) { if (!closed.includes(r.closed)) closed.push(r.closed); continue }
    if (r.skip) { skipped[r.skip] = (skipped[r.skip] ?? 0) + 1; continue }
    const ck = r.row.attrs.content_key
    if (seen.has(r.key) || (ck && seen.has(ck))) { skipped.duplicate_in_batch = (skipped.duplicate_in_batch ?? 0) + 1; continue }
    seen.add(r.key); if (ck) seen.add(ck); rows.push(r.row); if (r.photos?.length) photos.set(r.key, r.photos)
  }
  return { rows, photos, skipped, closed }
}
