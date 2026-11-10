import type { Review } from './types';

export const OT_LABEL: Record<string, string> = { it: 'Tăng ca ít', vua: 'Tăng ca vừa', nhieu: 'Tăng ca nhiều' };

// 회사 후기 숫자 요약 — 목록·상세·첫 화면이 모두 이 함수를 쓴다.
export function summarize(reviews: Review[]) {
  const pays = reviews.map((r) => r.monthlyPayManwon).filter((n): n is number => typeof n === 'number');
  const ot = reviews.map((r) => r.overtime).filter(Boolean) as string[];
  const dorms = reviews.map((r) => r.dorm).filter((d): d is boolean => typeof d === 'boolean');
  const viets = reviews.map((r) => r.vietnameseCount).filter((n): n is number => typeof n === 'number');
  const most = (arr: string[]) => arr.sort((a, b) => arr.filter((x) => x === b).length - arr.filter((x) => x === a).length)[0];
  return {
    count: reviews.length,
    pay: pays.length ? `Lương ~${Math.round(pays.reduce((a, b) => a + b, 0) / pays.length)} vạn won` : null,
    overtime: ot.length ? OT_LABEL[most(ot)] : null,
    dorm: dorms.length ? (dorms.filter(Boolean).length >= dorms.length / 2 ? 'Có ký túc xá' : 'Không ký túc xá') : null,
    viet: viets.length ? `~${Math.round(viets.reduce((a, b) => a + b, 0) / viets.length)} người Việt` : null,
  };
}
