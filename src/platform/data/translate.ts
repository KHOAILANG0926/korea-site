// 사용자가 쓴 글의 자동 번역 자리. 번역 서비스(제공자)가 정해지면 provider만 채운다. 화면 글자 번역(i18n)과 별개.
export interface TranslateProvider { translate(text: string, from: string, to: string): Promise<string> }
export const provider: TranslateProvider | null = null
export const canTranslate = () => provider !== null
