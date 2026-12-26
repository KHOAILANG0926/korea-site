// 병원 목록 사진(대표 2026-12-26 "사진 다 넣어"). 그 병원의 실제 사진이 있으면 그것, 없으면 진료과 참고 사진('참고 사진' 표시).
// 다른 병원 건물 사진을 그 병원처럼 쓰지 않는다. 출처 = public/photos/hospitals/SOURCES.md
import type { Hospital } from './data'

/** '시도|병원 이름' → [파일, 찍은 사람·이용 조건] */
const OWN: Record<string, [string, string]> = {
  "서울|연세대학교의과대학세브란스병원": ["h01", "Bak1999, CC BY-SA 4.0"],
  "서울|삼육서울병원": ["h02", "Younghopark7, CC BY-SA 3.0"],
  "서울|서울대학교병원": ["h03", "Kimhs5400, CC BY 4.0"],
  "서울|서울아산병원": ["h04", "Edit4567, CC BY-SA 4.0"],
  "대구|경북대학교병원": ["h05", "대외, CC BY-SA 4.0"],
  "서울|건국대학교병원": ["h06", "Mobius6, CC BY-SA 4.0"],
  "서울|경찰병원": ["h07", "IRTC1015, Public domain"],
  "경남|국립마산병원": ["h08", "Centrair, CC BY-SA 3.0"],
  "서울|국립중앙의료원": ["h09", "parkyongjoo, CC BY-SA 3.0"],
  "충남|단국대학교의과대학부속병원": ["h10", "HanKooKin, Public domain"],
  "서울|서울특별시서울의료원": ["h11", "hyolee2, CC BY-SA 3.0"],
  "서울|이화여자대학교의과대학부속목동병원": ["h12", "호로조, CC BY-SA 3.0"],
  "광주|전남대학교병원": ["h13", "Neoalpha, CC0"],
  "제주|제주대학교병원": ["h14", "thddbwnd, CC BY 3.0"],
  "광주|조선대학교병원": ["h15", "chosun university hospital, CC BY-SA 4.0"],
  "경남|창원파티마병원": ["h16", "Jilly713, CC BY 4.0"],
  "대구|더블유병원": ["h17", "W-hospital, CC BY-SA 4.0"],
  "경남|통영적십자병원": ["h18", "95016maphack, CC0"],
  "서울|한양대학교병원": ["h19", "최광모, CC BY-SA 4.0"],
  "경남|경상남도마산의료원": ["h20", "hyolee2, CC BY-SA 4.0"],
  "강원|강원대학교병원": ["h21", "Neoalpha, CC0"],
  "충북|충북대학교병원": ["h22", "hyolee2, CC BY-SA 3.0"],
  "서울|서울특별시보라매병원": ["h23", "Kth696586 This photo was taken with Samsung Galaxy A30, CC BY-SA 3.0"],
  "서울|대림성모병원": ["h24", "Kth696586 This photo was taken with Samsung Galaxy A30, CC BY-SA 3.0"],
  "서울|서울적십자병원": ["h25", "Abasaa, Public domain"],
  "경북|경상북도안동의료원": ["h26", "hyolee2, CC BY-SA 3.0"],
  "강원|강원특별자치도원주의료원": ["h27", "Neoalpha, CC0"],
  "경기|한림대학교동탄성심병원": ["h28", "revi, CC BY 2.0 kr"],
  "충북|충청북도 청주의료원": ["h29", "hyolee2, CC BY-SA 3.0"],
  "인천|가톨릭관동대학교 국제성모병원": ["h30", "Ishprmkt, CC BY-SA 4.0"],
  "강원|연세대학교 원주세브란스기독병원": ["h31", "Choi Kwang-mo, CC0"],
  "전북|정읍아산병원": ["h32", "Leedkmn, CC BY-SA 3.0"],
  "경기|수원중앙병원": ["h33", "Nt, CC BY-SA 4.0"],
  "서울|서울특별시서남병원": ["h34", "Prseonam, CC BY-SA 4.0"],
  "대전|대전을지대학교병원": ["h35", "이강철, CC BY-SA 4.0"],
  "서울|강북삼성병원": ["h36", "Abasaa, Public domain"],
  "경기|성남시의료원": ["h37", "성남시의료원, CC BY-SA 4.0"],
  "서울|에이치플러스양지병원": ["h38", "에이치플러스 양지병원, CC BY-SA 4.0"],
  "대구|계명대학교동산병원": ["h39", "Rushanziatdinov, CC BY-SA 4.0"],
  "경남|성균관대학삼성창원병원": ["h40", "Chunrock, CC BY-SA 4.0"],
  "서울|기쁨병원": ["h41", "Surgeonkang, CC BY 4.0"],
  "서울|경희대학교병원": ["h42", "Dushan Hanuska, CC BY-SA 2.0"],
  "서울|고려대학교의과대학부속구로병원": ["h43", "Korea University Medicine PR Manager, CC BY-SA 4.0"],
  "부산|고신대학교복음병원": ["h44", "LittleT889, CC BY-SA 4.0"],
  "경기|분당서울대학교병원": ["h45", "Myminje, CC0"],
  "서울|연세대학교의과대학 강남세브란스병원": ["h46", "Parkyongjoo, CC BY-SA 3.0"],
  "서울|강동경희대학교병원": ["h47", "ko:User:Pectus Solentis, CC BY-SA 2.0 kr"],
  "경기|단원병원": ["h48", "Somde123, CC BY-SA 4.0"],
  "인천|가톨릭대학교인천성모병원": ["h49", "Narubaru7, CC BY 4.0"],
  "부산|부산대학교병원": ["h50", "Abasaa, Public domain"],
  "경기|순천향대학교부속부천병원": ["h51", "Narubaru7, CC BY 4.0"],
  "인천|의료법인 길의료재단 길병원": ["h52", "Narubaru7, CC BY 4.0"],
  "서울|고려대학교의과대학부속병원(안암병원)": ["h53", "U2em, CC BY-SA 3.0"],
  "경기|가톨릭대학교부천성모병원": ["h54", "Narubaru7, CC BY 4.0"],
  "경북|안동병원": ["h55", "경북안동, CC BY-SA 4.0"],
  "경기|고려대학교의과대학부속안산병원": ["h56", "Aspere, CC0"],
  "경기|연세본사랑병원": ["h57", "Narubaru7, CC BY 4.0"],
  "경기|자인의료재단(더자인병원)": ["h58", "조수원, CC BY-SA 4.0"],
  "전북|익산병원": ["h59", "선영0328, CC BY-SA 4.0"],
  "충남|충청남도 공주의료원": ["h60", "Bongsun This photo was taken with Samsung Galaxy S7, CC BY-SA 4.0"],
  "충남|순천향대학교부속 천안병원": ["h61", "Bongsun, CC BY-SA 4.0"],
  "대구|보강병원": ["h62", "Boganghp, CC BY-SA 4.0"],
  "대전|근로복지공단 대전병원": ["h63", "Exj, CC BY-SA 4.0"],
  "경기|동국대학교일산불교병원": ["h64", "hyolee2, CC BY-SA 4.0"],
  "경기|시화병원": ["h65", "시화병원, CC BY-SA 4.0"],
  "경기|아주대학교병원": ["h66", "silsagusi, CC BY 2.5"],
  "경기|국민건강보험공단일산병원": ["h67", "Kth696586 This photo was taken with Samsung Galaxy A30, CC BY-SA 4.0"],
  "경기|안성동인병원": ["h68", "95016maphack, CC BY-SA 3.0"],
  "경기|안성성모병원": ["h69", "95016maphack, CC BY-SA 3.0"],
  "경기|경기도의료원 이천병원": ["h70", "hyolee2, CC BY-SA 4.0"],
  "경기|경기도의료원파주병원": ["h71", "hyolee2, CC BY-SA 3.0"],
  "경기|경기도의료원의정부병원": ["h72", "hyolee2, CC BY-SA 3.0"],
  "경기|평택성모병원": ["h73", "Twotwo2019, CC BY-SA 4.0"],
  "경북|동국대학교의과대학경주병원": ["h74", "User:85 At, CC BY-SA 4.0"],
  "서울|가톨릭대학교서울성모병원": ["h75", "Aspere, CC0"],
  "서울|자생한방병원": ["h76", "Mirim Ji, CC BY-SA 4.0"],
  "서울|인제대학교 상계백병원": ["h77", "User:U2em, CC BY-SA 3.0"],
  "서울|연세건우병원": ["h78", "연세건우병원, CC BY 4.0"],
  "경기|경기도의료원 안성병원": ["h79", "95016maphack, CC BY-SA 4.0"],
}
const POOL = {
  dental: "d01 d02 d03 d04 d05 d06 d07".split(' '),
  child: "d08 d09 d10 d11 d12 d13".split(' '),
  obgyn: "d14 d15 d16 d17 d18 d19 d20".split(' '),
  scan: "d21 d22 d23 d24 d25".split(' '),
  surgery: "d26 d27 d28 d29".split(' '),
  eye: "d30 d31 d32".split(' '),
  oriental: "d33 d34 d35 d36".split(' '),
  rehab: "d37 d36 d38 d39".split(' '),
  skin: "d40 d41 d42 d43 d44".split(' '),
  ent: "d45 d46 d47 d41".split(' '),
  doctor: "d48 d49 d50 d51 d52 d47 d53 d54 d55".split(' '),
  inside: "d56 d57 d58 d59 d60 d61 d29 d62 d63 d64".split(' '),
}
type Pool = keyof typeof POOL
/** 과 번호(text.ts DEPTS 순서) → 사진 묶음. 없는 과는 진료실 사진. */
const BY_DEPT: Record<number, Pool> = { 1: 'child', 2: 'obgyn', 3: 'scan', 4: 'skin', 5: 'ent', 6: 'eye', 7: 'surgery', 8: 'scan', 9: 'scan', 12: 'rehab', 13: 'rehab', 15: 'skin', 17: 'dental', 18: 'oriental' }
const poolOf = (h: Hospital, picked: number[]): Pool => { const d = h.depts.find((x) => picked.includes(x)); if (d === undefined && h.kind <= 2) return 'inside'; return BY_DEPT[d ?? h.depts[0]] ?? 'doctor' }

export const hasOwnPhoto = (h: Pick<Hospital, 'sido' | 'name'>) => `${h.sido}|${h.name}` in OWN
export interface HosPhoto { src: string; own: boolean; by?: string }
/** 보이는 줄 순서대로 사진을 정한다. 같은 묶음은 차례로 돌려 쓰고, 바로 앞줄과 같은 사진은 피한다. */
export function photosFor(list: Hospital[], picked: number[]): HosPhoto[] {
  const turn: Partial<Record<Pool, number>> = {}; let last = ''
  return list.map((h) => {
    const o = OWN[`${h.sido}|${h.name}`]; const url = (f: string) => `/photos/hospitals/${f}.webp`
    if (o) { last = o[0]; return { src: url(o[0]), own: true, by: `© ${o[1]}` } }
    const k = poolOf(h, picked); const a = POOL[k]; let i = turn[k] ?? 0; if (a[i % a.length] === last) i++
    turn[k] = i + 1; last = a[i % a.length]; return { src: url(last), own: false }
  })
}
