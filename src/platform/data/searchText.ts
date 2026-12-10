// 검색어 정규화(한 곳): DB의 fold_text()와 같은 규칙 — 소문자, 베트남어 성조 제거, đ→d. 한글은 그대로 둔다.
const MARKS = /[\u0300-\u036f]/g
export const fold = (s: string): string => s.normalize('NFD').replace(MARKS, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').normalize('NFC').toLowerCase()
/** 검색어를 낱말로 나눈다(중복 제거, 앞 8개). */
export const tokens = (q: string): string[] => [...new Set(fold(q).split(/[\s,()%*\\]+/).filter(Boolean))].slice(0, 8)
/** 모든 낱말이 대상 글에 들어 있으면 true(검색어가 비면 true). */
export const matchesQuery = (text: string, q: string): boolean => { const f = fold(text); return tokens(q).every((w) => f.includes(w)) }
