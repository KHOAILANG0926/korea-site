// 모임 글(Facebook)의 방·숙소(대표 2026-12-27 "방하고 숙소도 진행하자"): 방을 내놓거나 넘기거나 같이 살 사람을 찾는 글만 받는다.
// 금액은 등록 화면과 같은 만원 단위 숫자, 적히지 않은 칸은 비운다. 사진·연락처·14일 자동 마감은 중고 물건(used.js)과 같은 길을 쓴다.
const TYPES = ['one', 'two', 'gosiwon', 'share']
const man = (v, max) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n * 10) / 10 : null }

/** 수집기가 보낸 방 칸 → 화면이 쓰는 칸(blocks/living의 room). 모양·범위가 맞는 값만. 월세 없이 보증금만 있으면 '전세'로 읽히므로 금액을 쓰지 않는다. */
export function cleanRoom(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}; const out = {}
  if (TYPES.includes(r.roomType)) out.roomType = r.roomType
  const deposit = man(r.deposit, 100000); const rent = man(r.rent, 1000); const fee = man(r.fee, 200)
  if (r.deal === 'jeonse' && deposit && !rent) Object.assign(out, { deal: 'jeonse', deposit })
  else if (rent) Object.assign(out, { deal: 'monthly', rent }, deposit !== null ? { deposit } : {})
  if (fee) out.fee = fee
  if (/^\d{1,2}$/.test(String(r.floor ?? ''))) out.floor = String(r.floor)
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(r.from ?? ''))) out.from = r.from
  if (/^[가-힣0-9]{1,15}역$/.test(String(r.station ?? ''))) out.station = r.station
  return out
}
/** 가격 글(한국 표기 한 줄, 등록 화면의 방 글과 같음): 월세 300/35 · 전세 4000. 보증금을 모르면 0으로 적지 않고 '월세 65' */
export const roomPrice = (r) => (r.deal === 'jeonse' ? `전세 ${r.deposit}` : r.rent ? `월세 ${r.deposit === undefined ? '' : `${r.deposit}/`}${r.rent}` : '')
