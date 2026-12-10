// 회원 입력 규칙(가입·재설정·계정 화면이 같이 쓴다). 서버(Supabase) 규칙과 같거나 더 엄격하지 않게: 비밀번호 최소 6자.
export const PASSWORD_MIN = 6
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** 0(약함)~3(강함). 길이·글자 종류로만 본다(외부 서비스 없음). */
export function passwordStrength(pw: string): 0 | 1 | 2 | 3 {
  if (pw.length < PASSWORD_MIN) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length
  const score = (pw.length >= 10 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds >= 2 && pw.length >= 8 ? 1 : 0)
  return Math.max(1, Math.min(3, score)) as 1 | 2 | 3
}

/** 나라별 휴대전화 국가번호(표시 언어·나라 목록과 같은 코드). */
export const DIAL: Record<string, string> = { KR: '+82', VN: '+84', JP: '+81', CN: '+86', US: '+1', TH: '+66', PH: '+63', ID: '+62', MN: '+976', UZ: '+998' }
export const dialFor = (country: string) => DIAL[country] ?? '+82'

/** "+국가번호 번호" 한 줄로 합친다. 숫자 7~14자리가 아니면 null(형식 오류). 앞의 0(국내 번호)은 뺀다. 번호가 비어 있으면 빈 문자열(선택 항목). */
export function joinPhone(dial: string, local: string): string | null {
  const digits = local.replace(/[^\d]/g, '').replace(/^0+/, '')
  if (!digits) return ''
  if (digits.length < 7 || digits.length > 14) return null
  return `${dial} ${digits}`
}
/** 저장된 "+82 1012345678"을 (국가번호, 번호)로 나눈다. 모양이 다르면 기본 국가번호에 통째로. */
export function splitPhone(stored: string | undefined, fallbackDial: string): { dial: string; local: string } {
  const m = /^(\+\d{1,3}) (\d+)$/.exec(stored ?? '')
  return m ? { dial: m[1], local: m[2] } : { dial: fallbackDial, local: (stored ?? '').replace(/[^\d]/g, '') }
}
