-- 운영 확인 SQL(읽기 전용): staff_role 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_role_check' and pg_get_constraintdef(oid) like '%staff%') then missing := missing || '권한 값에 staff 없음'::text; end if;
  if to_regprocedure('public.is_staff()') is null then missing := missing || '함수 없음: is_staff'::text; end if;
  if to_regprocedure('public.staff_trash_listing(uuid,text)') is null then missing := missing || '함수 없음: staff_trash_listing'::text; end if;
  if to_regprocedure('public.staff_restore_listing(uuid)') is null then missing := missing || '함수 없음: staff_restore_listing'::text; end if;
  if has_function_privilege('anon', 'public.staff_trash_listing(uuid,text)', 'execute') or has_function_privilege('anon', 'public.staff_restore_listing(uuid)', 'execute') then missing := missing || '익명이 휴지통 함수를 실행 가능'::text; end if;
  if has_function_privilege('anon', 'public.admin_set_role(uuid,text)', 'execute') then missing := missing || '익명이 admin_set_role 실행 가능'::text; end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_listings_staff_log' and tgrelid = 'public.listings'::regclass) then missing := missing || '트리거 없음: trg_listings_staff_log'::text; end if;
  if not exists (select 1 from pg_constraint where conname = 'admin_actions_action_check' and pg_get_constraintdef(oid) like '%listing_trash%') then missing := missing || '관리 기록 종류에 listing_trash 없음'::text; end if;
  if has_table_privilege('authenticated', 'public.admin_actions', 'insert') then missing := missing || '회원이 관리 기록을 직접 쓸 수 있음'::text; end if;
  if has_column_privilege('authenticated', 'public.profiles', 'role', 'update') then missing := missing || 'role을 회원이 고칠 수 있음'::text; end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'listings' and policyname = 'listings_update' and qual like '%is_staff%') then missing := missing || 'listings_update 정책에 직원 없음'::text; end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'listings' and policyname = 'listings_delete' and qual like '%is_staff%') then missing := missing || '직원이 공고를 실제로 지울 수 있음(휴지통만 허용)'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(staff_role): %', array_to_string(missing, ' / '); end if;
end $$;
