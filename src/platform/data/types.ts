// 공통(core) 데이터 모양. 서비스(jobs/living/plaza/finance)는 이 모양만 보고 서로의 표를 직접 읽지 않는다.
export type Gender = 'male' | 'female' | 'other'
export type ThreadKind = 'dm' | 'group' | 'job' | 'trade'
/** 등록물 종류는 블록이 정한다(BlockDef.kinds). 코드에 목록을 박아 두지 않는다. DB는 형식(소문자·숫자·_)만 검사. */
export type ListingKind = string

export interface Member {
  id: string
  nickname: string
  country: string // 사는 나라 (표시 언어와 별개)
  language: string // 표시 언어
  bio: string
  /** 국적(선택, 사는 나라와 별개) */
  nationality?: string
  /** 프로필 사진 주소(없으면 기본 아바타) */
  avatarUrl?: string | null
  /** 휴대전화(선택, 인증 전 저장만) */
  phone?: string
  /** 약관 동의 시각. 서버 모드에서 비어 있으면 첫 로그인 때 받는다. */
  termsAcceptedAt?: number | null
  /** 마케팅 수신 동의(선택, 기본 거부) */
  marketingOptIn?: boolean
  seeker: { headline: string; visa: string } | null
  business: { name: string } | null
  /** 권한(관리자는 DB의 profiles.role로만 정해진다) */
  role: 'user' | 'admin'
  /** 정지 해제 시각(없으면 정지 아님). 본인과 관리자에게만 채워진다. */
  suspendedUntil?: number | null
  createdAt: number
  lastSeen: number
}
export interface Character { memberId: string; name: string; age: number; gender: Gender; city: string; updatedAt: number }
export interface Thread { id: string; kind: ThreadKind; title: string; memberIds: string[]; ref: string | null; createdAt: number }
/** 대화 첨부(사진·파일). url은 저장소가 정한다(서버 모드는 비공개 버킷 서명 주소 예정 — 이슈 #65 제기 2). */
export interface MessageMedia { kind: 'image' | 'file'; url: string; name: string; mime: string; size: number }
/** 대화 글. 아래 선택 칸은 B07 공통 인터페이스 초안(이슈 #65) — 칸이 없는 저장분은 '없음'으로 읽는다. */
export interface Message {
  id: string; threadId: string; senderId: string; text: string; lang: string; createdAt: number
  /** 답장 대상 글 id(같은 대화방 안) */
  replyTo?: string | null
  media?: MessageMedia | null
  /** 마지막 수정 시각 */
  editedAt?: number | null
  /** 삭제 시각(지운 글은 text·media를 비우고 자리만 남긴다 — 답장 연결 유지) */
  deletedAt?: number | null
}
export interface Friend { a: string; b: string; status: 'pending' | 'accepted' } // a가 요청한 쪽
export interface Block { by: string; target: string }
export interface Report { id: string; reporterId: string; targetKind: 'member' | 'message' | 'listing'; targetId: string; reason: string; status?: 'open' | 'resolved'; createdAt: number }
export interface Listing { id: string; kind: ListingKind; ownerId: string; title: string; desc: string; price: string; city: string; /** 등록물이 속한 나라(빈 값 = 미지정) */ country: string; /** 서비스별 추가 칸(BlockKind.fields) */ attrs: Record<string, unknown>; imageUrl?: string | null; /** 주소 글자 */ address: string; /** 확인된 좌표(없으면 null) */ lat?: number | null; lng?: number | null; hidden: boolean; createdAt: number }
export interface Favorite { memberId: string; ref: string } // ref = "kind:id" (예 listing:abc)
export interface Notice { id: string; memberId: string; text: string; link: string | null; read: boolean; createdAt: number }

export interface State {
  members: Member[]
  characters: Character[]
  threads: Thread[]
  messages: Message[]
  reads: Record<string, number> // `${threadId}:${memberId}` → 마지막으로 읽은 시각
  friends: Friend[]
  blocks: Block[]
  reports: Report[]
  listings: Listing[]
  favorites: Favorite[]
  notices: Notice[]
  currentMemberId: string | null
}
export const emptyState = (): State => ({
  members: [], characters: [], threads: [], messages: [], reads: {}, friends: [], blocks: [], reports: [],
  listings: [], favorites: [], notices: [], currentMemberId: null,
})
