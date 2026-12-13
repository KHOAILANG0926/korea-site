/**
 * 보낸 글의 언어를 글자로 고른다(번역 대상 판정용). 회원 설정 언어와 다른 말로 써도 맞는 언어를 기록한다.
 * 한글이 많으면 ko, 베트남어 전용 글자(ă·â·đ·ê·ô·ơ·ư·성조 부호)가 있으면 vi.
 * 주소(URL)·이메일·@이름은 언어가 아니라 세지 않는다.
 * 부호 없는 라틴 글자만 있으면 베트남어를 부호 없이 쓰는 경우가 많아, 설정이 vi면 vi·아니면 en. 글자가 없으면(이모지·숫자) 설정 언어.
 */
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/g
const LATIN = /[a-zA-ZÀ-ɏḀ-ỿ]/g
const VI_ONLY = /[ăâđêôơưĂÂĐÊÔƠỪ-̣̃̉Ạ-ỹ]|[àáảãạèéẻẽẹìíỉĩịòóỏõọùúủũụỳýỷỹỵ]/gi
export function detectLang(text: string, fallback: string): string {
  const s = text.normalize('NFC').replace(/\b(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+|@\S+/gi, ' ')
  const ko = s.match(HANGUL)?.length ?? 0; const latin = s.match(LATIN)?.length ?? 0
  if (ko + latin === 0) return fallback
  if (ko >= latin) return 'ko'
  if ((s.match(VI_ONLY)?.length ?? 0) > 0) return 'vi'
  if (latin < 2) return fallback
  return fallback.startsWith('vi') ? 'vi' : 'en'
}
