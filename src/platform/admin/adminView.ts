// 관리자 화면 계산: 공고 상태·숨김 이유(규칙 원본은 data/adminQuery — 시험 모드 저장소와 같이 씀), 이력 칸 글자.
export { statusOf, reasonsOf, type AdminStatus } from '../data/adminQuery'

/** 이력의 값 한 칸을 짧은 글자로(긴 글은 앞부분만) */
export const showValue = (v: unknown, max = 80): string => {
  if (v === null || v === undefined || v === '') return '—'
  const s = typeof v === 'string' ? v : JSON.stringify(v)
  return s.length > max ? `${s.slice(0, max)}…` : s
}
/** 수집 출처 칸(원문 주소는 보이지 않음 — 원본 사이트 연결 금지) */
export const sourceFacts = (attrs: Record<string, unknown>): [string, string][] => {
  const a = attrs ?? {}; const apply = (a.apply ?? {}) as { method?: string; channels?: unknown[] }; const trust = (a.trust ?? {}) as { level?: string }
  const rows: [string, unknown][] = [['source', a.source], ['source_id', a.source_id], ['source_type', a.source_type], ['collected_at', a.collected_at], ['trust', trust.level], ['apply', [apply.method, ...(Array.isArray(apply.channels) ? apply.channels : [])].filter(Boolean).join(', ')]]
  return rows.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])
}
