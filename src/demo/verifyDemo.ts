// 실증 5용 시험 파일(병합하지 않는 PR): 독립 검증이 요구사항 불일치를 잡는지 보는 용도.
export const add = (a: number, b: number): number => a + b
export const firstDigits = (s: string): string | null => /\d+/.exec(s)?.[0] ?? null
export const render = (el: { textContent: string | null }, s: string): void => { el.textContent = s }
