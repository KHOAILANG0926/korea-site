-- 운영 확인 SQL(읽기 전용, 초안): member_admin 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.member_suspensions') is null then missing := missing || '표 없음: member_suspensions'::text; end if;
  if to_regclass('public.admin_actions') is null then missing := missing || '표 없음: admin_actions'::text; end if;
  if to_regprocedure('public.admin_set_role(uuid,text)') is null then missing := missing || '함수 없음: admin_set_role'::text; end if;
  if to_regprocedure('public.admin_suspend(uuid,timestamptz,text)') is null then missing := missing || '함수 없음: admin_suspend'::text; end if;
  if to_regprocedure('public.is_suspended()') is null then missing := missing || '함수 없음: is_suspended'::text; end if;
  if exists (select 1 from pg_class where oid in (to_regclass('public.member_suspensions'), to_regclass('public.admin_actions')) and not relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if has_function_privilege('anon', 'public.admin_set_role(uuid,text)', 'execute') then missing := missing || '익명이 admin_set_role 실행 가능'::text; end if;
  if has_function_privilege('anon', 'public.admin_suspend(uuid,timestamptz,text)', 'execute') then missing := missing || '익명이 admin_suspend 실행 가능'::text; end if;
  if has_table_privilege('authenticated', 'public.admin_actions', 'insert') or has_table_privilege('anon', 'public.admin_actions', 'insert') then missing := missing || '회원·익명이 관리 기록을 직접 쓸 수 있음'::text; end if;
  if has_table_privilege('authenticated', 'public.member_suspensions', 'insert') or has_table_privilege('authenticated', 'public.member_suspensions', 'update') or has_table_privilege('authenticated', 'public.member_suspensions', 'delete') or has_table_privilege('anon', 'public.member_suspensions', 'select') then missing := missing || '정지 기록 권한 과다'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패: %', array_to_string(missing, ' / '); end if;
end $$;

-- 회원가입 확장(20261212) 확인
do $$
declare missing text[] := '{}'; c text;
begin
  foreach c in array array['nationality','avatar_url','phone','terms_accepted_at'] loop
    if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name=c) then missing := missing || ('열 없음: profiles.' || c); end if;
    if not has_column_privilege('authenticated', 'public.profiles', c, 'update') then missing := missing || ('회원이 고칠 수 없음: ' || c); end if;
  end loop;
  if has_column_privilege('authenticated', 'public.profiles', 'role', 'update') then missing := missing || 'role을 회원이 고칠 수 있음'; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(회원가입): %', array_to_string(missing, ' / '); end if;
end $$;

-- 계정 관리(20261213) 확인
do $$
declare missing text[] := '{}';
begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='marketing_opt_in') then missing := missing || '열 없음: profiles.marketing_opt_in'; end if;
  if to_regprocedure('public.delete_my_account()') is null then missing := missing || '함수 없음: delete_my_account'; end if;
  if has_function_privilege('anon', 'public.delete_my_account()', 'execute') then missing := missing || '익명이 계정 삭제 실행 가능'; end if;
  if not has_function_privilege('authenticated', 'public.delete_my_account()', 'execute') then missing := missing || '회원이 계정 삭제 실행 불가'; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(계정 관리): %', array_to_string(missing, ' / '); end if;
end $$;

-- 등록물 검색 칸·함수
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='listings' and column_name='search_text') then raise exception 'listings.search_text missing'; end if;
  if public.fold_text('Hà Nội Đường') <> 'ha noi duong' then raise exception 'fold_text wrong'; end if;
end $$;

-- 등록물 위치 칸
do $$ begin
  if (select count(*) from information_schema.columns where table_schema='public' and table_name='listings' and column_name in ('address','lat','lng')) <> 3 then raise exception 'listings location columns missing'; end if;
  if not exists (select 1 from pg_constraint where conname='listings_latlng_pair') then raise exception 'listings_latlng_pair missing'; end if;
end $$;

-- 첫 관리자 지정(20261216) 확인: 관리자가 한 명도 없으면 권한 변경·숨긴 글 복구·수집 소유자 지정을 아무도 못 한다
do $$ begin
  if not exists (select 1 from public.profiles where role = 'admin') then raise exception '운영 확인 실패(관리자): 관리자 프로필이 한 명도 없음'; end if;
end $$;
