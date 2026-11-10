import { useEffect, useState } from 'react';
import type { VisaCode } from './visa';

// 로그인 전 임시: 고른 비자를 이 기기에만 기억한다(3단계에서 회원 정보로 옮김).
const KEY = 'ks_visa';

export function useVisa(): [VisaCode, (v: VisaCode) => void] {
  const [visa, setVisa] = useState<VisaCode>(() => {
    try { return (localStorage.getItem(KEY) as VisaCode) || 'NONE'; } catch { return 'NONE'; }
  });
  useEffect(() => {
    try { localStorage.setItem(KEY, visa); } catch { /* 저장 불가 환경은 무시 */ }
  }, [visa]);
  return [visa, setVisa];
}
