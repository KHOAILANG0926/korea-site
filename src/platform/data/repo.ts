// 화면과 저장소 사이의 유일한 통로. 구현은 둘: LocalRepo(브라우저, 시험용) / SupabaseRepo(전용 DB).
// 서비스(blocks/*)는 Supabase·localStorage를 직접 만지지 않고 이 인터페이스만 쓴다(자동 검사로 강제).
import type { Realtime } from './realtime'
import type { AdminListingQuery, AdminListingPage, AdminStats, BulkAction, ActionLogRow } from './adminQuery'
import type { IntentSchemaKind, SearchIntent } from '../search/intent'
import type { Application, ApplicationStatus, Character, ExchangeRate, Gender, Listing, ListingKind, Member, Message, MessageKind, Notice, QnaTopic, Question, QuestionRow, RecruitPeriod, ReportKind, Role, Thread } from './types'

export interface AuthUser { id: string; email: string | null }
export interface ThreadSummary { thread: Thread; title: string; otherId: string | null; last: Message | null; unread: number; memberCount: number }
export interface FriendEntry { member: Member; status: 'pending-in' | 'pending-out' | 'accepted' }
export type FriendStatus = 'none' | FriendEntry['status']
/** 가입 때 함께 받는 공통 회원 정보(필수: 사는 나라·사용 언어. 나머지는 선택). */
export interface SignUpExtra { country: string; language: string; nationality?: string; phone?: string; avatar?: File | null; marketing?: boolean; /** 기업회원 가입이면 사업체 이름 */ business?: string }
/** 계정 화면에 보여 줄 로그인 정보(이메일·로그인 방식·메일 확인 여부) */
export interface AuthInfo { email: string | null; providers: string[]; emailConfirmed: boolean }
export interface PersonHit { character: Character; online: boolean }
/** reads: 구성원별 마지막으로 읽은 시각(ms). 내 글을 몇 명이 읽었는지 계산하는 데 쓴다. */
export interface ChatFile { path: string; name: string; size: number; mime: string }
export interface ConversationData { thread: Thread; members: Member[]; messages: Message[]; reads: Record<string, number> }
/** 관리자 화면에서 고칠 수 있는 공고 칸 */
export interface ListingPatch { title?: string; desc?: string; price?: string; city?: string; address?: string }
export type { AdminListingQuery, AdminListingPage, AdminStats, BulkAction, ActionLogRow } from './adminQuery'
export interface ReportRow { id: string; reporterId: string; targetKind: string; targetId: string; reason: string; status: string; createdAt: number }
export interface ProfilePatch { nickname?: string; country?: string; language?: string; nationality?: string; phone?: string; avatarUrl?: string | null; /** true면 지금 약관에 동의한 것으로 기록 */ acceptTerms?: boolean; marketingOptIn?: boolean; bio?: string; seeker?: Member['seeker']; business?: Member['business'] }
export interface ListingQuery { kinds?: ListingKind[]; query?: string; ownerId?: string; /** 지정하면 그 나라 등록물과 나라 미지정 등록물만 */ country?: string; /** 지역(시·도) 이름이 같은 것만 — 서버에서 거른다 */ city?: string; /** 쪽 번호(0부터, 한 쪽 LISTING_PAGE건). 0쪽에만 채용 대상 우선 공고를 더한다 */ page?: number }
/** 목록 한 쪽 건수 */
export const LISTING_PAGE = 100
export interface NewListing { kind: ListingKind; title: string; desc: string; price: string; city: string; country?: string; attrs?: Record<string, unknown>; imageUrl?: string | null; address?: string; lat?: number | null; lng?: number | null; /** 모집 마감 시각(업체가 정함, 기본 기간·상한 없음) */ expiresAt?: number | null; /** 상시 채용(마감일과 함께 쓸 수 없음). 둘 다 없으면 마감일 미기재 */ alwaysOpen?: boolean }
export interface PeopleQuery { name?: string; gender?: Gender | ''; city?: string }

/** 저장소는 영역별 인터페이스의 합이다. 서비스(블록)는 필요한 영역만 쓰고, 영역을 나눠 만들거나 시험용 가짜로 바꿀 수 있다. */
export interface CoreRepo {
  readonly mode: 'local' | 'supabase'
  /** 공통 실시간 연결(대화·접속자·통화 신호가 같이 씀). */
  readonly realtime: Realtime
  /** 데이터가 바뀌면(내가 바꿨거나 실시간으로 남이 바꿨거나) 알려 준다. */
  subscribe(fn: () => void): () => void
}
/** 로그인·회원 */
export interface AccountRepo {
  session(): Promise<AuthUser | null>
  signInGoogle(): Promise<void>
  signInEmail(email: string, password: string): Promise<void>
  signUpEmail(email: string, password: string, nickname: string, extra?: SignUpExtra): Promise<'signed-in' | 'confirm-email'>
  /** 비밀번호 재설정 메일 보내기 / 메일 링크로 들어온 뒤 새 비밀번호 저장 */
  requestPasswordReset(email: string): Promise<void>
  updatePassword(password: string): Promise<void>
  /** 프로필 사진 바꾸기(null이면 기본 아바타로). 올리기 전에 작게 줄인다. */
  setAvatar(file: File | null): Promise<void>
  /** 계정 관리 */
  authInfo(): Promise<AuthInfo | null>
  resendConfirmation(email: string): Promise<void>
  /** 새 이메일로 확인 메일을 보낸다(확인 전까지 기존 이메일 유지). */
  changeEmail(email: string): Promise<void>
  /** 모든 기기에서 로그아웃 */
  signOutEverywhere(): Promise<void>
  /** 본인 계정과 연결된 자료를 모두 지운다(되돌릴 수 없음). */
  deleteAccount(): Promise<void>
  signOut(): Promise<void>
  /** Zalo 로그인(Zalo 앱 설정 VITE_ZALO_APP_ID가 있는 서버 모드에서만 존재). 시작은 Zalo 화면으로 이동, finish는 돌아온 code로 세션을 열고 돌아갈 경로를 돌려준다. */
  zalo?: { start(redirectTo?: string): Promise<void>; finish(code: string | null, state: string | null): Promise<string | undefined> }
  localMembers?(): Promise<Member[]>
  localSwitch?(id: string): Promise<void>
  me(): Promise<Member | null>
  member(id: string): Promise<Member | null>
  updateProfile(patch: ProfilePatch): Promise<void>
  heartbeat(): Promise<void>
}
/** 광장(캐릭터·사람 찾기·대화방 목록) */
export interface PlazaRepo {
  myCharacter(): Promise<Character | null>
  saveCharacter(c: { name: string; age: number; gender: Gender; city: string }): Promise<void>
  findPeople(q: PeopleQuery): Promise<PersonHit[]>
  onlinePeople(): Promise<PersonHit[]>
  rooms(): Promise<(Thread & { memberCount: number })[]>
}
/** 대화(1:1·그룹·문의) */
export interface ChatRepo {
  openDirect(otherId: string, kind?: 'dm' | 'job' | 'trade', ref?: string | null): Promise<string>
  createRoom(title: string): Promise<string>
  joinRoom(threadId: string): Promise<void>
  leaveRoom(threadId: string): Promise<void>
  /** 그룹 방장만: 내보내고 스스로 재참여 못 하게 함 */
  kickMember(threadId: string, memberId: string): Promise<void>
  /** 그룹 참여자가 수락된 친구를 초대(강퇴된 사람은 방장만 — 강퇴 해제) */
  inviteToRoom(threadId: string, memberId: string): Promise<void>
  threads(): Promise<ThreadSummary[]>
  conversation(threadId: string): Promise<ConversationData | null>
  send(threadId: string, text: string): Promise<void>
  /** 사진·파일·음성·일정·통화 기록·답장 */
  sendRich(threadId: string, input: { kind: MessageKind; text?: string; replyTo?: string | null; meta?: Record<string, unknown> }): Promise<void>
  editMessage(messageId: string, text: string): Promise<void>
  deleteMessage(messageId: string): Promise<void>
  respondAppointment(messageId: string, answer: 'accepted' | 'declined'): Promise<void>
  /** 대화 첨부 업로드(비공개 저장소, 그 대화방 참여자만 읽음). 반환 값을 sendRich의 meta로 보낸다. */
  uploadChatFile(threadId: string, file: File | Blob, name: string): Promise<ChatFile>
  /** 첨부 열람 주소(짧은 시간만 유효) */
  attachmentUrl(path: string): Promise<string>
  markRead(threadId: string): Promise<void>
}
/** 친구·차단·신고 */
export interface SocialRepo {
  friends(): Promise<FriendEntry[]>
  friendStatus(otherId: string): Promise<FriendStatus>
  requestFriend(otherId: string): Promise<void>
  acceptFriend(otherId: string): Promise<void>
  removeFriend(otherId: string): Promise<void>
  block(otherId: string): Promise<void>
  unblock(otherId: string): Promise<void>
  blocked(): Promise<Member[]>
  report(kind: ReportKind, targetId: string, reason: string): Promise<void>
}
/** 등록물(일자리·방·중고·상점 … 종류는 블록이 정함) */
export interface ListingRepo {
  createListing(input: NewListing): Promise<Listing>
  listings(q?: ListingQuery): Promise<Listing[]>
  listing(id: string): Promise<Listing | null>
  hideListing(id: string): Promise<void>
  /** 모집 기간 변경(작성자): 날짜 = 연장·변경(상한 없음) / 상시 채용 / 미기재 / 지금 = 채용 마감 */
  setRecruitPeriod(id: string, p: RecruitPeriod): Promise<void>
}
/** 간편 지원 · 지원 현황 · 채용 관리(하나의 지원 기록을 지원자·작성자가 같이 본다) */
export interface ApplicationRepo {
  /** 간편 지원(메시지는 선택). 취소했던 지원은 다시 지원된다. 지원 번호를 돌려준다. */
  apply(listingId: string, message?: string): Promise<string>
  /** 내가 낸 지원(지원 현황) */
  myApplications(): Promise<Application[]>
  /** 내 글에 온 지원(채용 관리) */
  receivedApplications(): Promise<Application[]>
  /** 작성자: viewed·accepted·rejected / 지원자: withdrawn */
  setApplicationStatus(id: string, status: ApplicationStatus): Promise<void>
}
export interface QuestionQuery { topic?: QnaTopic | null; query?: string; /** 답이 없는 질문만 */ open?: boolean; /** 1부터 */ page?: number; perPage?: number }
/** 질문/답변. 읽기는 누구나, 쓰기는 로그인 회원 */
export interface QnaRepo {
  questions(q?: QuestionQuery): Promise<{ total: number; rows: QuestionRow[] }>
  /** 답변은 고른 답 → 도움 많은 답 → 먼저 쓴 답 순서. 없거나 내린 글이면 null */
  question(id: string): Promise<Question | null>
  askQuestion(q: { topic: QnaTopic; title: string; body: string; imageUrl?: string | null }): Promise<string>
  answerQuestion(questionId: string, body: string): Promise<void>
  /** 질문한 사람: 답 고르기(다시 누르면 풀림) */
  pickAnswer(answerId: string): Promise<void>
  /** 도움 됐어요(다시 누르면 취소) */
  toggleHelpful(answerId: string): Promise<void>
  /** 질문·답변 내리기(쓴 사람·직원) */
  removeQna(id: string): Promise<void>
  /** 질문/답변 글 번역 { 원문: 번역 }(서버 연결 모드에서만). full = 질문 하나의 답변까지 */
  translateQna?(ids: string[], to: string, full: boolean): Promise<Record<string, string>>
}
/** 관심·알림 */
export interface InboxRepo {
  favoriteIds(): Promise<string[]>
  toggleFavorite(ref: string): Promise<void>
  favoriteListings(): Promise<Listing[]>
  notices(): Promise<Notice[]>
  markNoticesRead(): Promise<void>
}
/** 파일 */
export interface FileRepo { uploadImage(file: File): Promise<string> }
/** 글 번역(서버 연결 모드에서만 존재. 서버에 번역 키가 없으면 unsupported 오류) */
export interface TranslateRepo {
  translate?(text: string, to: string, messageId?: string): Promise<string>
  /** 등록물 제목·설명 번역(서버가 DB의 글을 읽어 번역하고, 같은 글은 저장된 번역을 다시 쓴다) */
  translateListing?(listingId: string, to: string): Promise<{ title: string; desc: string }>
  /** 목록·메인 카드의 공고 제목 묶음 번역: { 원문: 번역 }. 번역이 없는 글은 빠진다(화면은 원문). 한 번에 최대 30건. */
  translateListingTitles?(ids: string[], to: string): Promise<Record<string, string>>
  /** 메인 AI 검색: 검색어를 찾을 조건으로 바꾼다(서버 연결 모드에서만. 한도·장애면 RepoError — 화면은 기본 검색만 보인다) */
  searchIntent?(q: string, schema: IntentSchemaKind[]): Promise<SearchIntent>
  /** 방 상세의 AI 문의: 그 방 글에 적힌 내용만으로 답한다. message = 글에 없는 것을 올린 사람에게 물을 문장(없으면 빈 글). 질문은 저장하지 않는다 */
  askRoom?(listingId: string, q: string, lang: string, history: { q: string; a: string }[]): Promise<{ answer: string; message: string }>
}
/** 환율(급여 동 환산용). 누구나 읽는다(서버가 하루 한 번 저장). */
export interface RateRepo {
  exchangeRates(): Promise<ExchangeRate[]>
}
/** 웹 푸시 알림(서버 연결 모드에서만 존재). publicKey가 null이면 서버 미설정 → 알림 켜기를 숨긴다. 새 메시지 푸시는 send·sendRich가 저장 뒤 스스로 요청한다. */
export interface PushRepo { pushKey?(): Promise<string | null>; savePushSubscription?(sub: { endpoint: string; p256dh: string; auth: string }): Promise<void>; deletePushSubscription?(endpoint: string): Promise<void> }
/** 주소 → 좌표(서버 연결 모드에서만 존재. 서버에 지도 키가 없으면 unsupported, 못 찾으면 not_found) */
export interface GeoRepo { geocode?(address: string): Promise<{ lat: number; lng: number }>; suggestAddress?(text: string): Promise<AddressHit[]> }
/** 주소 자동 완성 한 줄(한국, 번지까지 맞은 주소만). region = 시·도 이름 */
export interface AddressHit { road: string; jibun: string; building: string; region: string; lat: number; lng: number }
/** 관리자 */
export interface AdminRepo {
  adminReports(): Promise<ReportRow[]>
  adminResolveReport(id: string): Promise<void>
  adminHideListing(id: string): Promise<void>
  /** 검수 목록(직원 이상): 숨김·휴지통 포함 전체 DB에서 서버가 거르고 쪽을 나눈다(상한 없음) */
  adminListings(q: AdminListingQuery): Promise<AdminListingPage>
  /** 대시보드 숫자(직원 이상, 전체 DB 기준) */
  adminListingStats(): Promise<AdminStats>
  /** 여러 공고 한꺼번에 공개·숨김·휴지통·되살리기(직원 이상, 200건까지). 처리한 건수 */
  adminBulkListings(ids: string[], action: BulkAction, reason?: string): Promise<number>
  /** 작업 이력(관리자만): 작업자·시간·대상·바뀐 칸 전후 값 */
  adminActionLog(limit: number, offset: number): Promise<{ rows: ActionLogRow[]; total: number }>
  adminSetHidden(id: string, hidden: boolean): Promise<void>
  /** 가입 회원 목록(관리자만, 읽기 전용) */
  adminMembers(): Promise<Member[]>
  adminSetRole(id: string, role: Role): Promise<void>
  /** 공고 고치기(직원·관리자). 바뀐 칸은 DB가 관리 기록에 남긴다. version(읽은 시각)을 주면 그사이 남이 고쳤을 때 덮어쓰지 않고 conflict */
  adminEditListing(id: string, patch: ListingPatch, version?: string): Promise<void>
  /** 휴지통(직원·관리자): 숨기고 누가·언제·왜 지웠는지 남긴다. 줄은 지우지 않는다. */
  adminTrashListing(id: string, reason: string): Promise<void>
  /** 휴지통에서 되살리기(휴지통 전 공개·숨김 상태로) */
  adminRestoreListing(id: string): Promise<void>
  /** until=null이면 정지 해제 */
  adminSuspend(id: string, until: number | null, reason?: string): Promise<void>
}
export type Repo = CoreRepo & AccountRepo & PlazaRepo & ChatRepo & SocialRepo & ListingRepo & ApplicationRepo & QnaRepo & InboxRepo & FileRepo & TranslateRepo & RateRepo & PushRepo & GeoRepo & AdminRepo
