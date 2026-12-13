-- #89: 다른 회원의 휴대전화·약관 동의 시각·수신 동의를 읽지 못하게 한다.
-- 공개 칸만 열 단위로 읽게 하고, 본인 개인 칸은 본인 전용 함수로만 준다. 수정 권한(update 칸)은 그대로다.
revoke select on public.profiles from anon, authenticated;
grant select (id, nickname, country, language, bio, seeker, business, role, last_seen, created_at, nationality, avatar_url)
  on public.profiles to authenticated;

create or replace function public.my_private_profile()
returns table (phone text, terms_accepted_at timestamptz, marketing_opt_in boolean)
language sql stable security definer set search_path = public as $$
  select p.phone, p.terms_accepted_at, p.marketing_opt_in from public.profiles p where p.id = auth.uid()
$$;
revoke all on function public.my_private_profile() from public, anon;
grant execute on function public.my_private_profile() to authenticated;
