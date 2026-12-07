// 공통(core) 데이터 모양. 서비스(jobs/living/plaza/finance)는 이 모양만 보고 서로의 표를 직접 읽지 않는다.
export type Gender = 'male' | 'female' | 'other'
export type ThreadKind = 'dm' | 'group' | 'job' | 'trade'
export type ListingKind = 'job' | 'room' | 'used' | 'shop'

export interface Member {
  id: string
  nickname: string
  country: string // 사는 나라 (표시 언어와 별개)
  language: string // 표시 언어
  bio: string
  seeker: { headline: string; visa: string } | null
  business: { name: string } | null
  createdAt: number
  lastSeen: number
}
export interface Character { memberId: string; name: string; age: number; gender: Gender; city: string; updatedAt: number }
export interface Thread { id: string; kind: ThreadKind; title: string; memberIds: string[]; ref: string | null; createdAt: number }
export interface Message { id: string; threadId: string; senderId: string; text: string; lang: string; createdAt: number }
export interface Friend { a: string; b: string; status: 'pending' | 'accepted' } // a가 요청한 쪽
export interface Block { by: string; target: string }
export interface Report { id: string; reporterId: string; targetKind: 'member' | 'message' | 'listing'; targetId: string; reason: string; createdAt: number }
export interface Listing { id: string; kind: ListingKind; ownerId: string; title: string; desc: string; price: string; city: string; imageUrl?: string | null; hidden: boolean; createdAt: number }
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
