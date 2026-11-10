// 메뉴 정의는 이 한 곳에서만 한다 (아래 메뉴·PC 위 메뉴·첫 화면 바로가기가 모두 여기를 씀).
export type NavItem = { path: string; label: string };

export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Trang chủ' },
  { path: '/cong-dong', label: 'Cộng đồng' },
  { path: '/cong-ty', label: 'Công ty' },
  { path: '/viec-lam', label: 'Việc làm' },
  { path: '/toi', label: 'Tôi' },
];
