-- 20261210 적용 뒤 운영 확인 SQL이 찾아낸 권한 문제 보정: Supabase는 새 표에 로그인·익명 역할의 쓰기 권한을 기본으로 붙인다.
-- 새 표 2개는 쓰기를 관리 함수(security definer)로만 하므로 쓰기 권한을 모두 거두고 읽기만 남긴다(RLS 정책은 그대로). 권한 축소만 하는 변경.
revoke all on public.member_suspensions, public.admin_actions from anon, authenticated;
grant select on public.member_suspensions, public.admin_actions to authenticated;
