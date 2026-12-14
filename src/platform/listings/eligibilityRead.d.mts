export interface Eligibility { level: '' | 'korean_only' | 'vietnamese' | 'foreigner'; visas: string[]; eps: boolean; evidence: string[] }
export function readVisas(text: string): string[]
export function readEligibility(text: string): Eligibility | null
