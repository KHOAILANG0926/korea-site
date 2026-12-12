-- 운영 확인 SQL(읽기 전용): message_translations 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.message_translations') is null then missing := missing || '표 없음: message_translations'::text; end if;
  if to_regprocedure('public.claim_translation(bigint,text,uuid)') is null then missing := missing || '함수 없음: claim_translation'::text; end if;
  if to_regprocedure('public.save_translation(bigint,text,uuid,text)') is null then missing := missing || '함수 없음: save_translation'::text; end if;
  if to_regprocedure('public.release_translation(bigint,text,uuid)') is null then missing := missing || '함수 없음: release_translation'::text; end if;
  if has_function_privilege('authenticated', 'public.release_translation(bigint,text,uuid)', 'execute') or has_function_privilege('anon', 'public.release_translation(bigint,text,uuid)', 'execute') then missing := missing || '회원·익명이 release_translation 실행 가능'::text; end if;
  if exists (select 1 from pg_class where oid = to_regclass('public.message_translations') and not relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if has_table_privilege('authenticated', 'public.message_translations', 'insert') or has_table_privilege('authenticated', 'public.message_translations', 'update') or has_table_privilege('authenticated', 'public.message_translations', 'delete') or has_table_privilege('anon', 'public.message_translations', 'select') then missing := missing || '번역 표 권한 과다'::text; end if;
  if has_function_privilege('anon', 'public.claim_translation(bigint,text,uuid)', 'execute') or has_function_privilege('anon', 'public.save_translation(bigint,text,uuid,text)', 'execute') or has_function_privilege('authenticated', 'public.claim_translation(bigint,text,uuid)', 'execute') or has_function_privilege('authenticated', 'public.save_translation(bigint,text,uuid,text)', 'execute') then missing := missing || '회원·익명이 번역 함수 실행 가능(서버 전용이어야 함)'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(번역 저장): %', array_to_string(missing, ' / '); end if;
end $$;
