// 비자 목록과 "스스로 구직 가능한가" 판단은 이 한 곳에서만 한다 (CLAUDE.md 0절 대상 정리).
export type VisaCode =
  | 'E-9' | 'E-8' | 'H-2' | 'E-7' | 'D-2' | 'D-4' | 'D-10'
  | 'F-2' | 'F-4' | 'F-5' | 'F-6' | 'NONE';

export const VISAS: { code: VisaCode; label: string }[] = [
  { code: 'E-9', label: 'E-9 · Lao động phổ thông (EPS)' },
  { code: 'E-8', label: 'E-8 · Lao động thời vụ' },
  { code: 'H-2', label: 'H-2 · Thăm thân làm việc' },
  { code: 'E-7', label: 'E-7 · Lao động chuyên môn' },
  { code: 'D-2', label: 'D-2 · Du học' },
  { code: 'D-4', label: 'D-4 · Học tiếng' },
  { code: 'D-10', label: 'D-10 · Tìm việc' },
  { code: 'F-2', label: 'F-2 · Cư trú' },
  { code: 'F-4', label: 'F-4 · Kiều bào' },
  { code: 'F-5', label: 'F-5 · Vĩnh trú' },
  { code: 'F-6', label: 'F-6 · Kết hôn' },
  { code: 'NONE', label: 'Chưa có / Bỏ qua' },
];

// E-9·E-8은 정부 배정이라 일자리 연결 대신 회사 이야기·이직 안내를 보여 준다.
export function canJobSearch(visa: VisaCode): boolean {
  return visa !== 'E-9' && visa !== 'E-8';
}
