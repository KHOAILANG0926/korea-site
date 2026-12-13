-- 운영 확인 SQL(읽기 전용): translation_usage 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.translation_usage_daily') is null then missing := missing || '표 없음: translation_usage_daily'::text; end if;
  if to_regprocedure('public.record_translation_usage(text,text,integer,integer,numeric,integer)') is null then missing := missing || '함수 없음: record_translation_usage'::text; end if;
  if exists (select 1 from pg_class where oid = to_regclass('public.translation_usage_daily') and not relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if has_table_privilege('authenticated', 'public.translation_usage_daily', 'insert') or has_table_privilege('authenticated', 'public.translation_usage_daily', 'update') or has_table_privilege('authenticated', 'public.translation_usage_daily', 'delete') or has_table_privilege('anon', 'public.translation_usage_daily', 'select') then missing := missing || '사용량 표 권한 과다'::text; end if;
  if has_function_privilege('anon', 'public.record_translation_usage(text,text,integer,integer,numeric,integer)', 'execute') or has_function_privilege('authenticated', 'public.record_translation_usage(text,text,integer,integer,numeric,integer)', 'execute') then missing := missing || '회원·익명이 사용량 기록 가능(서버 전용이어야 함)'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(번역 사용량): %', array_to_string(missing, ' / '); end if;
end $$;
