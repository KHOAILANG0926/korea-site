export interface Eligibility { level: '' | 'korean_only' | 'vietnamese' | 'foreigner'; visas: string[]; eps: boolean; /** 베트남어 능력 요구·우대(국적 조건 아님) */ lang_vi?: boolean; evidence: string[] }
export function readVisas(text: string): string[]
export function readEligibility(text: string): Eligibility | null
