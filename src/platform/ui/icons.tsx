// 단순 선 아이콘(외부 그림 없이 SVG). 크기·색은 글자 따라간다.
import type { ReactNode } from 'react'
const I = ({ children, size = 24 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
export const Icon = {
  phone: (p?: { size?: number }) => <I {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" /></I>,
  video: (p?: { size?: number }) => <I {...p}><rect x="3" y="6" width="12" height="12" rx="2" /><path d="M15 10l6-3v10l-6-3" /></I>,
  star: (p?: { size?: number }) => <I {...p}><path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z" /></I>,
  send: (p?: { size?: number }) => <I {...p}><path d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></I>,
  back: (p?: { size?: number }) => <I {...p}><path d="M15 19l-7-7 7-7" /></I>,
  briefcase: (p?: { size?: number }) => <I {...p}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></I>,
  home: (p?: { size?: number }) => <I {...p}><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10M10 20v-6h4v6" /></I>,
  bag: (p?: { size?: number }) => <I {...p}><path d="M5 8h14l-1 12H6L5 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></I>,
  bed: (p?: { size?: number }) => <I {...p}><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.6" /></I>,
  search: (p?: { size?: number }) => <I {...p}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></I>,
  camera: (p?: { size?: number }) => <I {...p}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></I>,
  mic: (p?: { size?: number }) => <I {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></I>,
  bell: (p?: { size?: number }) => <I {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 21h4" /></I>,
  swap: (p?: { size?: number }) => <I {...p}><path d="M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4" /></I>,
  eye: (p?: { size?: number }) => <I {...p}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></I>,
  eyeOff: (p?: { size?: number }) => <I {...p}><path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2" /></I>,
  heart: (p?: { size?: number }) => <I {...p}><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" /></I>,
  plus: (p?: { size?: number }) => <I {...p}><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M12 8v8M8 12h8" /></I>,
  chat: (p?: { size?: number }) => <I {...p}><path d="M4 5h16v11H9l-5 4z" /><path d="M8 10h8M8 13h5" /></I>,
  user: (p?: { size?: number }) => <I {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></I>,
  users: (p?: { size?: number }) => <I {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2 20a7 7 0 0 1 14 0M16 5a3.5 3.5 0 0 1 0 6M18 14a7 7 0 0 1 4 6" /></I>,
  pin: (p?: { size?: number }) => <I {...p}><path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></I>,
  chevron: (p?: { size?: number }) => <I {...p}><path d="M9 6l6 6-6 6" /></I>,
}
export type IconName = keyof typeof Icon
