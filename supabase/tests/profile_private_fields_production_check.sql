-- #89 운영 점검: 로그인 회원이 다른 회원의 개인 칸을 읽을 수 있으면 실패한다.
do $$
begin
  if has_column_privilege('authenticated', 'public.profiles', 'phone', 'select') then raise exception 'profiles.phone readable by authenticated'; end if;
  if has_column_privilege('authenticated', 'public.profiles', 'marketing_opt_in', 'select') then raise exception 'profiles.marketing_opt_in readable by authenticated'; end if;
  if has_column_privilege('authenticated', 'public.profiles', 'terms_accepted_at', 'select') then raise exception 'profiles.terms_accepted_at readable by authenticated'; end if;
  if has_table_privilege('anon', 'public.profiles', 'select') then raise exception 'profiles readable by anon'; end if;
  if not has_column_privilege('authenticated', 'public.profiles', 'nickname', 'select') then raise exception 'profiles.nickname not readable'; end if;
  if not has_function_privilege('authenticated', 'public.my_private_profile()', 'execute') then raise exception 'my_private_profile not executable'; end if;
  if has_function_privilege('anon', 'public.my_private_profile()', 'execute') then raise exception 'my_private_profile executable by anon'; end if;
end $$;
