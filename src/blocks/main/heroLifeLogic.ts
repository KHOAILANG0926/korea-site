// 메인 상단 사진(941x1365) 위에서 움직이는 장식 사람들. 진짜 접속자가 아니라 각자 화면에서만 도는 장식이다.
// 좌표는 모두 원본 사진 픽셀(941x1365) 기준이라 화면 크기와 상관없이 같은 곳에 놓인다.
export const IMG_W = 941
export const IMG_H = 1365
export const HORIZON = 650

export type Pt = [number, number]
export type Walker = {
  id: string; w: number; h: number; fx: number; fy: number; v: number
  /** 길을 따라 오가는 사람(위 강가 ↔ 아래 광장 쪽). 없으면 way 안에서 돌아다닌다. */
  chain?: Pt[]; way?: Pt[]
}

// 왼쪽 길: 강가 → 건물 사이 → 광장 쪽 / 오른쪽 길: 오른쪽 건물 앞 → 광장 쪽 (사진 아래쪽은 흰색으로 흐려진다)
const CL: Pt[] = [[500, 1022], [470, 1080], [430, 1140], [412, 1230], [388, 1312]]
const CR: Pt[] = [[725, 1195], [760, 1240], [800, 1300], [820, 1330]]

export const WALKERS: Walker[] = [
  { id: 'kids', w: 38, h: 61, fx: 425, fy: 1202, v: 17, chain: CL },
  { id: 'wman', w: 22, h: 65, fx: 366, fy: 1186, v: 19, chain: CL },
  { id: 'r7', w: 28, h: 45, fx: 491, fy: 1047, v: 10, chain: CL },
  { id: 'tman', w: 24, h: 69, fx: 725, fy: 1192, v: 20, chain: CR },
  { id: 'bpk', w: 31, h: 58, fx: 876, fy: 1281, v: 22, chain: CR },
  { id: 'r1', w: 16, h: 34, fx: 606, fy: 987, v: 11, way: [[606, 987], [560, 960], [520, 965], [590, 1000]] },
  { id: 'r2', w: 14, h: 30, fx: 581, fy: 1010, v: 12, way: [[581, 1010], [540, 1030], [500, 1010], [600, 985]] },
  { id: 'r3', w: 15, h: 40, fx: 646, fy: 1048, v: 13, way: [[646, 1048], [600, 1040], [560, 1015], [630, 1000]] },
  { id: 'r4', w: 16, h: 29, fx: 676, fy: 1060, v: 12, way: [[676, 1060], [640, 1050], [610, 1030], [668, 1045]] },
]

/** 멀수록 작게(원근). 처음 서 있던 자리의 크기가 1이다. */
export function depth(y: number, y0: number): number { return Math.max(0.4, (y - HORIZON) / (y0 - HORIZON)) }

/** 길(chain)의 다음 지점: 끝에 닿으면 방향을 바꾼다. */
export function nextChainIndex(i: number, dir: 1 | -1, len: number): { i: number; dir: 1 | -1 } {
  let ni = i + dir, nd = dir
  if (ni >= len) { ni = len - 2; nd = -1 }
  if (ni < 0) { ni = 1; nd = 1 }
  return { i: ni, dir: nd }
}

export function nearestIndex(c: Pt[], x: number, y: number): number {
  let bi = 0, bd = Infinity
  c.forEach((n, i) => { const d = Math.hypot(n[0] - x, n[1] - y); if (d < bd) { bd = d; bi = i } })
  return bi
}

/** 둘이 가까이 스치면 인사를 나눈다(원근 반영). */
export function closeEnough(a: { x: number; y: number; y0: number }, b: { x: number; y: number; y0: number }): boolean {
  const d = (depth(a.y, a.y0) + depth(b.y, b.y0)) / 2
  return Math.hypot(a.x - b.x, (a.y - b.y) * 1.6) < 46 * d
}

export const SAY_KEYS = ['home.life1', 'home.life2', 'home.life3', 'home.life4', 'home.life5', 'home.life6'] as const
