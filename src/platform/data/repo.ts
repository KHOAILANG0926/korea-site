// 화면과 저장소 사이의 유일한 통로. 구현은 둘: LocalRepo(브라우저, 시험용) / SupabaseRepo(전용 DB).
// 서비스(blocks/*)는 Supabase·localStorage를 직접 만지지 않고 이 인터페이스만 쓴다(자동 검사로 강제).
import type { Realtime } from './realtime'
import type { Application, ApplicationStatus, Character, Gender, Listing, ListingKind, Member, Message, Notice, RecruitPeriod, Thread } from './types'

export interface AuthUser { id: string; email: string | null }
export interface ThreadSummary { thread: Thread; title: string; otherId: string | null; last: Message | null; unread: number; memberCount: number }
export interface FriendEntry { member: Member; status: 'pending-in' | 'pending-out' | 'accepted' }
export type FriendStatus = 'none' | FriendEntry['status']
/** 가입 때 함께 받는 공통 회원 정보(필수: 사는 나라·사용 언어. 나머지는 선택). */
export interface SignUpExtra { country: string; language: string; nationality?: string; phone?: string; avatar?: File | null; marketing?: boolean; /** 기업회원 가입이면 사업체 이름 */ business?: string }
/** 계정 화면에 보여 줄 로그인 정보(이메일·로그인 방식·메일 확인 여부) */
export interface AuthInfo { email: string | null; providers: string[]; emailConfirmed: boolean }
export interface PersonHit { character: Character; online: boolean }
export interface ConversationData { thread: Thread; members: Member[]; messages: Message[] }
export interface ReportRow { id: string; reporterId: string; targetKind: string; targetId: string; reason: string; status: string; createdAt: number }
export interface ProfilePatch { nickname?: string; country?: string; language?: string; nationality?: string; phone?: string; avatarUrl?: string | null; /** true면 지금 약관에 동의한 것으로 기록 */ acceptTerms?: boolean; marketingOptIn?: boolean; bio?: string; seeker?: Member['seeker']; business?: Member['business'] }
export interface ListingQuery { kinds?: ListingKind[]; query?: string; ownerId?: string; /** 지정하면 그 나라 등록물과 나라 미지정 등록물만 */ country?: string }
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
  threads(): Promise<ThreadSummary[]>
  conversation(threadId: string): Promise<ConversationData | null>
  send(threadId: string, text: string): Promise<void>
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
  report(kind: 'member' | 'message' | 'listing', targetId: string, reason: string): Promise<void>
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
export interface TranslateRepo { translate?(text: string, to: string, messageId?: string): Promise<string> }
/** 주소 → 좌표(서버 연결 모드에서만 존재. 서버에 지도 키가 없으면 unsupported, 못 찾으면 not_found) */
export interface GeoRepo { geocode?(address: string): Promise<{ lat: number; lng: number }> }
/** 관리자 */
export interface AdminRepo {
  adminReports(): Promise<ReportRow[]>
  adminResolveReport(id: string): Promise<void>
  adminHideListing(id: string): Promise<void>
  /** 숨김 포함 전체 등록물(관리자만) */
  adminListings(): Promise<Listing[]>
  adminSetHidden(id: string, hidden: boolean): Promise<void>
  /** 가입 회원 목록(관리자만, 읽기 전용) */
  adminMembers(): Promise<Member[]>
  adminSetRole(id: string, role: 'user' | 'admin'): Promise<void>
  /** until=null이면 정지 해제 */
  adminSuspend(id: string, until: number | null, reason?: string): Promise<void>
}
export type Repo = CoreRepo & AccountRepo & PlazaRepo & ChatRepo & SocialRepo & ListingRepo & ApplicationRepo & InboxRepo & FileRepo & TranslateRepo & GeoRepo & AdminRepo
