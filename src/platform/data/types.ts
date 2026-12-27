// 공통(core) 데이터 모양. 서비스(jobs/living/plaza/finance)는 이 모양만 보고 서로의 표를 직접 읽지 않는다.
export type Gender = 'male' | 'female' | 'other'
export type ThreadKind = 'dm' | 'group' | 'job' | 'trade'
/** 등록물 종류는 블록이 정한다(BlockDef.kinds). 코드에 목록을 박아 두지 않는다. DB는 형식(소문자·숫자·_)만 검사. */
export type ListingKind = string

/** 회원 권한: 일반 / 직원 / 관리자 */
export type Role = 'user' | 'staff' | 'admin'
export const isStaffRole = (r: Role | undefined | null): boolean => r === 'staff' || r === 'admin'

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
  /** 권한(DB의 profiles.role로만 정해진다): 직원(staff)은 관리자 페이지에서 공고·신고를 다루고, 권한·정지는 관리자(admin)만 */
  role: Role
  /** 정지 해제 시각(없으면 정지 아님). 본인과 관리자에게만 채워진다. */
  suspendedUntil?: number | null
  createdAt: number
  lastSeen: number
}
/** 마지막 접속이 이 시간 안이면 '접속 중'(광장·대화 공통) */
export const ONLINE_MS = 2 * 60 * 1000
export interface Character { memberId: string; name: string; age: number; gender: Gender; city: string; updatedAt: number }
/** 광장 그림을 누르면 들어가는, 모두가 함께 쓰는 대화방(방장 없음). DB는 plaza_room 마이그레이션이 만든다. */
export const PLAZA_ROOM = '00000000-0000-4000-8000-000000000b05'
export interface Thread { id: string; kind: ThreadKind; title: string; memberIds: string[]; ref: string | null; createdAt: number; /** 그룹 방장(만든 사람) */ createdBy?: string | null; /** 시험 모드 전용: 강퇴된 사람 */ bannedIds?: string[] }
export type MessageKind = 'text' | 'image' | 'video' | 'file' | 'voice' | 'call' | 'appointment'
/** 메시지. kind 외 칸은 B07 확장(없으면 글자 메시지). meta: 첨부({path,name,size,mime})·일정({at,place,state})·통화({mode,result,seconds}) */
export interface Message { id: string; threadId: string; senderId: string; text: string; lang: string; createdAt: number; kind?: MessageKind; replyTo?: string | null; meta?: Record<string, unknown>; editedAt?: number | null; deletedAt?: number | null }
export interface Friend { a: string; b: string; status: 'pending' | 'accepted' } // a가 요청한 쪽
export interface Block { by: string; target: string }
export type ReportKind = 'member' | 'message' | 'listing' | 'question' | 'answer'
export interface Report { id: string; reporterId: string; targetKind: ReportKind; targetId: string; reason: string; status?: 'open' | 'resolved'; createdAt: number }
export interface Listing { id: string; kind: ListingKind; ownerId: string; title: string; desc: string; price: string; city: string; /** 등록물이 속한 나라(빈 값 = 미지정) */ country: string; /** 서비스별 추가 칸(BlockKind.fields) */ attrs: Record<string, unknown>; imageUrl?: string | null; /** 주소 글자 */ address: string; /** 확인된 좌표(없으면 null) */ lat?: number | null; lng?: number | null; hidden: boolean; createdAt: number; /** 만료 시각(지나면 작성자·관리자만 봄, 작성자가 갱신). 없으면 만료 없음 */ expiresAt?: number | null; /** 상시 채용(원문·업체가 상시라고 함). 마감일도 상시도 없으면 '마감일 미기재' */ alwaysOpen?: boolean; /** 마지막 수정 시각(서버 updated_at 그대로) — 관리 화면이 읽은 뒤 남이 고쳤는지 확인(동시 수정) */ version?: string }
/** 지원 상태: 지원 → 작성자 확인 → 합격/불합격, 지원자가 취소(다시 지원 가능) */
export type ApplicationStatus = 'submitted' | 'viewed' | 'accepted' | 'rejected' | 'withdrawn'
/** 지원 기록 한 줄. 간편 지원·지원 현황(지원자)·채용 관리(작성자)가 같은 줄을 본다. */
export interface Application { id: string; listingId: string; applicantId: string; ownerId: string; message: string; status: ApplicationStatus; createdAt: number; updatedAt: number }
/** 만료됐는지(만료 시각이 없으면 만료 없음). 목록은 작성자 본인 조회가 아니면 만료된 글을 뺀다(DB도 남에게는 안 보여 줌). */
/** 모집 기간: 마감일 / 상시 채용 / 미기재 — 셋을 섞지 않는다 */
export interface RecruitPeriod { expiresAt: number | null; alwaysOpen: boolean }
export const isExpired = (l: Pick<Listing, 'expiresAt'>, now = Date.now()) => !!l.expiresAt && l.expiresAt <= now
export interface Favorite { memberId: string; ref: string } // ref = "kind:id" (예 listing:abc)
export interface Notice { id: string; memberId: string; text: string; link: string | null; read: boolean; createdAt: number }

/** 질문/답변(대표 2026-12-27). 목록 한 줄의 lead = 고른 답(없으면 도움 많은 답, 답이 없으면 질문 내용)의 앞부분 */
export const QNA_TOPICS = ['work', 'visa', 'home', 'health', 'money', 'korean', 'life'] as const
export type QnaTopic = (typeof QNA_TOPICS)[number]
export interface QuestionRow { id: string; topic: QnaTopic; title: string; lead: string; imageUrl: string | null; lang: string; answers: number; createdAt: number }
export interface Answer { id: string; body: string; lang: string; helpful: number; voted: boolean; ownerId: string; ownerName: string; createdAt: number }
export interface Question { id: string; topic: QnaTopic; title: string; body: string; imageUrl: string | null; lang: string; ownerId: string; ownerName: string; bestId: string | null; createdAt: number; answers: Answer[] }
/** 시험 모드 저장 모양(서버는 questions·answers·answer_helpful 표) */
export interface LocalQuestion { id: string; ownerId: string; topic: QnaTopic; title: string; body: string; imageUrl: string | null; lang: string; bestId: string | null; hidden: boolean; createdAt: number }
export interface LocalAnswer { id: string; questionId: string; ownerId: string; body: string; lang: string; helpful: string[]; hidden: boolean; createdAt: number }

/** 환율: 통화 1단위 = vndPerUnit 동(관리자가 넣은 값) */
export interface ExchangeRate { currency: string; vndPerUnit: number; source: string; updatedAt: number }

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
  applications: Application[]
  rates?: ExchangeRate[]
  questions?: LocalQuestion[]
  answers?: LocalAnswer[]
  /** 시험 모드 작업 이력(서버는 admin_actions 표) */
  adminLog?: { id: string; at: number; action: string; actorId: string; listingId: string | null; before: Record<string, unknown>; after: Record<string, unknown> }[]
  currentMemberId: string | null
}
export const emptyState = (): State => ({
  members: [], characters: [], threads: [], messages: [], reads: {}, friends: [], blocks: [], reports: [],
  listings: [], favorites: [], notices: [], applications: [], currentMemberId: null,
})
