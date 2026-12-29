import type { PcKey } from './pcText'

/** 아직 열지 않은 서비스. 열리면 여기서 빼고 LINK에 주소를 적는다(메뉴·사진·바닥글이 모두 이 표를 쓴다). */
export const SOON: PcKey[] = ['shopping', 'phone', 'move', 'clean', 'visa', 'korean', 'flight', 'car', 'reviews', 'events', 'ads']
const LINK: Partial<Record<PcKey, string>> = { jobs: '/jobs', part: '/jobs?type=part', full: '/jobs?type=full', room: '/living?kind=room', used: '/living?kind=used', shop: '/living?kind=shop', remit: '/finance', hospital: '/hospital', tips: '/tips', qna: '/qna' }
export const linkOf = (id: PcKey) => LINK[id] ?? `/soon/${id}`
/** 지금 보고 있는 메뉴인가(PC·휴대폰 머리 줄이 같이 쓴다) */
export const isHere = (k: PcKey, at: { pathname: string; search: string }) => { const [path, q] = linkOf(k).split('?'); return q ? at.pathname === path && at.search.includes(q) : at.pathname === path || at.pathname.startsWith(`${path}/`) }
