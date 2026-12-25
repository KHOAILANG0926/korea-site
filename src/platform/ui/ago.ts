/** 올라온 때를 '10분 전'처럼 화면 언어로. 목록·메인이 같이 쓴다. */
export const ago = (ms: number, lang: string) => {
  const m = Math.max(1, Math.round((Date.now() - ms) / 60000)); const f = new Intl.RelativeTimeFormat(lang, { numeric: 'always', style: 'narrow' })
  return m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day')
}
