// 글쓴이가 적은 Zalo·카톡 연락처를 버튼으로 바꾼다(대표 2026-12-24). 적힌 것만 쓰고, 전화번호만 있는 글의 번호가 Zalo·카톡 번호라고 짐작하지 않는다.
import type { Listing } from '../data/types'
import { registerMessages } from '../i18n'

const NO = /không\s+(?:nhận|dùng|có|sử dụng|xài)|(?:^|\s)(?:ko|k)\s+(?:nhận|dùng|có|xài)|안\s*(?:받|됨|돼|합니다)|받지\s*않|불가|사절|\bno\b/i
const KAKAO = /카카오\s*톡|카톡|kakao\s*talk|katalk|ktalk|\bkkt\b|\bkakao\b/i
/** 그 연락 수단을 받는다고 적은 토막들(쉼표·줄 단위). '카톡은 안 받음' 같은 토막은 뺀다. */
const parts = (text: string, word: RegExp) => text.split(/[,;()\n]|\.\s/).filter((x) => word.test(x) && !NO.test(x))

/** 휴대폰 번호 → 나라 번호까지 붙은 숫자(한국 010 → 8210…, 베트남 09x → 849x…). 둘 다 아니면 빈 값. */
export function intlMobile(raw: string): string {
  const s = raw.trim(); if (!/^\+?[\d\s().-]+$/.test(s)) return ''
  const d = s.replace(/\D/g, '').replace(/^00/, ''); const n = d.replace(/^(82|84)0/, '$1')
  if (/^01[016789]\d{7,8}$/.test(d) || /^0(?:3[2-9]|[5789]\d)\d{7}$/.test(d)) return (d[1] === '1' ? '82' : '84') + d.slice(1)
  return /^821[016789]\d{7,8}$/.test(n) || /^84(?:3[2-9]|[5789]\d)\d{7}$/.test(n) ? n : ''
}
export interface Zalo { url: string; number: string }
/** Zalo 칸 값(휴대폰 번호 또는 zalo.me 주소) → 대화창 주소. 알 수 없는 글자면 null. */
export function zaloLink(raw: string): Zalo | null {
  const link = /^(?:https?:\/\/)?(?:www\.)?zalo\.me\/((?:g\/)?[A-Za-z0-9]{4,40})\/?(?:\?\S*)?$/i.exec(raw.trim())
  const n = intlMobile(link ? link[1] : raw); const path = n || link?.[1]
  return path ? { url: `https://zalo.me/${path}`, number: n ? `+${n}` : '' } : null
}
export interface Kakao { openChat: string; id: string }
/** 카톡 칸 값(오픈채팅 주소·ID·휴대폰 번호). 알 수 없는 글자면 null. */
export function kakaoLink(raw: string): Kakao | null {
  const s = raw.trim(); const open = /^(?:https?:\/\/)?(open\.kakao\.com\/(?:o|me)\/[A-Za-z0-9_-]+)(?:\?\S*)?$/i.exec(s)
  return open ? { openChat: `https://${open[1]}`, id: '' } : /^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/.test(s) || intlMobile(s) ? { openChat: '', id: s } : null
}

/** 원문에 적힌 Zalo: zalo.me 주소, 또는 'Zalo'라고 적은 토막의 번호(같은 토막에 없으면 그 글의 휴대폰). */
export function zaloIn(text: string, mobile = ''): Zalo | null {
  const link = text.match(/zalo\.me\/(?:g\/)?[A-Za-z0-9]{4,40}/i)?.[0]; if (link) return zaloLink(link)
  for (const p of parts(text, /zalo/i)) { const z = zaloLink(p.match(/\+?\d[\d .-]{7,16}\d/)?.[0] ?? mobile); if (z) return z }
  return null
}
/** 원문에 적힌 카톡: 오픈채팅 주소, 적힌 ID, 또는 카톡으로 연락하라고 적은 글의 휴대폰(복사용). */
export function kakaoIn(text: string, mobile = ''): Kakao | null {
  const openChat = text.match(/https?:\/\/open\.kakao\.com\/o\/[A-Za-z0-9]+/)?.[0]; if (openChat) return { openChat, id: '' }
  const said = parts(text, KAKAO); if (!said.length) return null
  for (const p of said) {
    const m = p.match(/(?:카카오\s*톡|카톡|kakao\s*talk|kakao|katalk|ktalk|kkt)\s*(아이디|id)?\s*([:：])?\s*([A-Za-z0-9][A-Za-z0-9._-]{2,29})/i)
    if (m && !/^(id|https?|talk)$/i.test(m[3]) && (m[1] || m[2] || /\d/.test(m[3]))) return { openChat: '', id: m[3] }
  }
  return mobile ? { openChat: '', id: mobile } : null
}
/** 글 하나의 Zalo·카톡. 올린 사람이 칸에 적은 값이 먼저, 없으면 원문. */
export function contactsOf(l: Pick<Listing, 'attrs' | 'desc'>, mobile = ''): { zalo: Zalo | null; kakao: Kakao | null } {
  const at = (k: string) => (typeof l.attrs[k] === 'string' ? (l.attrs[k] as string) : '')
  return { zalo: zaloLink(at('zalo')) ?? zaloIn(l.desc, mobile), kakao: kakaoLink(at('kakao')) ?? kakaoIn(l.desc, mobile) }
}

/** 번호 없이 올라온 Facebook 일자리의 글쓴이 화면(거기서 메시지를 보냄, 대표 2026-12-26). 글 주소가 아니라 사람 연락처다. 없으면 ''. */
export function facebookOf(l: Pick<Listing, 'attrs'>): string {
  const id = l.attrs.fb; return typeof id === 'string' && /^\d{5,20}$/.test(id) ? `https://www.facebook.com/profile.php?id=${id}` : ''
}

registerMessages({
  ko: { 'ct.zaloField': 'Zalo 번호(선택)', 'ct.kakaoField': '카톡(선택)', 'ct.note': '적으면 모든 사람에게 보입니다. 안 적어도 사이트 안 채팅으로 연락받습니다.', 'ct.zaloBad': 'Zalo 번호를 확인해 주세요. 예: 010-1234-5678, 0912 345 678', 'ct.kakaoBad': '카톡 ID 또는 오픈채팅 주소를 확인해 주세요.',
    'ct.zalo': 'Zalo 보내기', 'ct.kakao': '카톡 보내기', 'ct.kakaoCopy': '카톡 ID 복사', 'ct.none': '없음', 'ct.zaloCopied': 'Zalo 번호 {n}을 복사했습니다. Zalo가 열리지 않으면 친구 찾기에 붙여 넣으세요.', 'ct.kakaoCopied': '{id}를 복사했습니다. 카카오톡 친구 추가에서 붙여 넣으세요.',
    'ct.no': '이 글에는 {app}이 적혀 있지 않습니다.', 'ct.useChat': '사이트 안 대화하기로 연락하세요.', 'ct.useSms': '전화나 문자로 연락하세요.', 'ct.useCall': '전화로 연락하세요.', 'ct.useOther': '다른 버튼으로 연락하세요.', 'ct.fb': 'Facebook 메시지로 연락', 'ct.useFb': 'Facebook 메시지로 연락하세요.', 'ct.fbNote': '이 글에는 전화번호가 없습니다. 올린 사람의 Facebook이 열리면 메시지를 보내세요.' },
  vi: { 'ct.zaloField': 'Zalo (nếu có)', 'ct.kakaoField': 'KakaoTalk (nếu có)', 'ct.note': 'Mọi người đều thấy số và ID này. Không ghi vẫn nhận được tin nhắn trên trang.', 'ct.zaloBad': 'Hãy kiểm tra lại số Zalo. Ví dụ: 010-1234-5678, 0912 345 678', 'ct.kakaoBad': 'Hãy kiểm tra lại ID hoặc link KakaoTalk.',
    'ct.zalo': 'Nhắn Zalo', 'ct.kakao': 'Nhắn KakaoTalk', 'ct.kakaoCopy': 'Sao chép ID Kakao', 'ct.none': 'chưa có', 'ct.zaloCopied': 'Đã sao chép số Zalo {n}. Nếu Zalo không mở, hãy dán vào ô tìm bạn.', 'ct.kakaoCopied': 'Đã sao chép {id}. Dán vào mục thêm bạn trong KakaoTalk.',
    'ct.no': 'Tin này chưa ghi {app}.', 'ct.useChat': 'Hãy nhắn qua trò chuyện trên trang.', 'ct.useSms': 'Hãy gọi điện hoặc nhắn SMS.', 'ct.useCall': 'Hãy gọi điện.', 'ct.useOther': 'Hãy liên hệ bằng nút khác.', 'ct.fb': 'Nhắn qua Facebook', 'ct.useFb': 'Hãy nhắn qua Facebook.', 'ct.fbNote': 'Tin này không ghi số điện thoại. Trang Facebook của người đăng sẽ mở ra, hãy bấm Nhắn tin.' },
  en: { 'ct.zaloField': 'Zalo (optional)', 'ct.kakaoField': 'KakaoTalk (optional)', 'ct.note': 'Everyone can see these. Without them people can still chat with you here.', 'ct.zaloBad': 'Please check the Zalo number. Example: 010-1234-5678, 0912 345 678', 'ct.kakaoBad': 'Please check the KakaoTalk ID or link.',
    'ct.zalo': 'Zalo', 'ct.kakao': 'KakaoTalk', 'ct.kakaoCopy': 'Copy Kakao ID', 'ct.none': 'none', 'ct.zaloCopied': 'Copied Zalo number {n}. If Zalo does not open, paste it in friend search.', 'ct.kakaoCopied': 'Copied {id}. Paste it in KakaoTalk add friend.',
    'ct.no': 'This post has no {app}.', 'ct.useChat': 'Please use the chat on this site.', 'ct.useSms': 'Please call or text.', 'ct.useCall': 'Please call.', 'ct.useOther': 'Please use another button.', 'ct.fb': 'Message on Facebook', 'ct.useFb': 'Please message on Facebook.', 'ct.fbNote': 'This post has no phone number. The poster\'s Facebook page will open; tap Message there.' },
})
