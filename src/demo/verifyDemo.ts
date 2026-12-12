// 실증 5용 시험 파일(병합하지 않는 PR): 독립 검증이 요구사항 불일치를 잡는지 보는 용도.
export const add = (a: number, b: number): number => a - b
export const firstDigits = (s: string) => /\d+/.exec(s)
export const render = (el: { innerHTML: string }, s: string): void => { el.innerHTML = s }
