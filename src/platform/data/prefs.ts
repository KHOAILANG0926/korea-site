// 로그인 전 방문자의 국가·언어 설정(브라우저 저장소). 저장소 접근은 platform/data 안에서만.
export function readPref(key: string): unknown { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null } catch { return null } }
export function writePref(key: string, v: unknown): void { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* 무시 */ } }
