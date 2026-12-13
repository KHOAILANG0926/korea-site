-- 운영 확인 SQL(읽기 전용): listing_applications 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'listings' and column_name = 'expires_at') then missing := missing || '칸 없음: listings.expires_at'::text; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'listings' and column_name = 'expires_at' and column_default is not null) then missing := missing || '마감 기본값이 있음(기본 기간 금지)'::text; end if;
  if to_regclass('public.listing_applications') is null then missing := missing || '표 없음: listing_applications'::text; end if;
  if exists (select 1 from pg_class where oid = to_regclass('public.listing_applications') and not relrowsecurity) then missing := missing || '지원 표 RLS 꺼짐'::text; end if;
  if has_table_privilege('authenticated', 'public.listing_applications', 'insert') or has_table_privilege('authenticated', 'public.listing_applications', 'update') or has_table_privilege('authenticated', 'public.listing_applications', 'delete') or has_table_privilege('anon', 'public.listing_applications', 'select') then missing := missing || '지원 표 권한 과다(쓰기는 함수로만)'::text; end if;
  if to_regprocedure('public.apply_listing(uuid,text)') is null or to_regprocedure('public.set_application_status(uuid,text)') is null then missing := missing || '함수 없음: apply_listing·set_application_status'::text; end if;
  if has_function_privilege('anon', 'public.apply_listing(uuid,text)', 'execute') or has_function_privilege('anon', 'public.set_application_status(uuid,text)', 'execute') then missing := missing || '익명이 지원 함수 실행 가능'::text; end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'listings' and policyname = 'listings_read' and qual like '%expires_at%') then missing := missing || '만료 읽기 정책 없음'::text; end if;
  if exists (select 1 from pg_trigger where tgname = 'trg_listings_check_expiry') then missing := missing || '기간 상한 트리거가 있음'::text; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'listings' and column_name = 'always_open') then missing := missing || '칸 없음: listings.always_open'::text; end if;
  if not exists (select 1 from pg_constraint where conname = 'listings_period_one') then missing := missing || '제약 없음: listings_period_one'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(지원·만료): %', array_to_string(missing, ' / '); end if;
end $$;
