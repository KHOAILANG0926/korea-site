// 카카오 지도(대표 2026-12-23 "카카오로 진행"). 열쇠(VITE_KAKAO_JS_KEY)는 브라우저에 보이는 공개 값이고 카카오에 등록한 우리 도메인에서만 쓰인다.
// 열쇠가 없거나 못 불러오면 null — 화면은 기존 지도로 대신한다(지도가 비어 보이지 않게).
/* eslint-disable @typescript-eslint/no-explicit-any */
const KEY = (import.meta as unknown as { env: Record<string, string | undefined> }).env.VITE_KAKAO_JS_KEY
let loading: Promise<any | null> | null = null
export function loadKakao(): Promise<any | null> {
  if (!KEY) return Promise.resolve(null)
  return (loading ??= new Promise((done) => {
    const s = document.createElement('script'); const end = setTimeout(() => done(null), 8000)
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(KEY)}&autoload=false`; s.async = true
    s.onload = () => { const m = (window as any).kakao?.maps; if (!m?.load) { clearTimeout(end); done(null); return } m.load(() => { clearTimeout(end); done(m) }) }
    s.onerror = () => { clearTimeout(end); done(null) }
    document.head.appendChild(s)
  }))
}
