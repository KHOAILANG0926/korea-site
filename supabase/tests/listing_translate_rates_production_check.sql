-- 운영 확인 SQL(읽기 전용): listing_translate_rates 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.text_translations') is null then missing := missing || '표 없음: text_translations'::text; end if;
  if to_regclass('public.exchange_rates') is null then missing := missing || '표 없음: exchange_rates'::text; end if;
  if exists (select 1 from pg_class where oid in (to_regclass('public.text_translations'), to_regclass('public.exchange_rates')) and not relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if has_table_privilege('authenticated', 'public.text_translations', 'select') or has_table_privilege('anon', 'public.text_translations', 'select') or has_table_privilege('authenticated', 'public.text_translations', 'insert') then missing := missing || '번역 표를 회원·익명이 직접 읽거나 씀'::text; end if;
  if has_table_privilege('authenticated', 'public.exchange_rates', 'insert') or has_table_privilege('authenticated', 'public.exchange_rates', 'update') or has_table_privilege('authenticated', 'public.exchange_rates', 'delete') then missing := missing || '환율 표 직접 쓰기 가능'::text; end if;
  if to_regprocedure('public.claim_text_translation(text,text)') is null or to_regprocedure('public.save_text_translation(text,text,uuid,text)') is null or to_regprocedure('public.release_text_translation(text,text,uuid)') is null then missing := missing || '번역 함수 없음'::text; end if;
  if has_function_privilege('authenticated', 'public.claim_text_translation(text,text)', 'execute') or has_function_privilege('anon', 'public.save_text_translation(text,text,uuid,text)', 'execute') or has_function_privilege('authenticated', 'public.save_text_translation(text,text,uuid,text)', 'execute') then missing := missing || '회원·익명이 번역 함수 실행 가능(서버 전용이어야 함)'::text; end if;
  if to_regprocedure('public.admin_set_rate(text,numeric,text)') is null or has_function_privilege('anon', 'public.admin_set_rate(text,numeric,text)', 'execute') then missing := missing || '환율 함수 없음 또는 익명 실행 가능'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(번역 저장·환율): %', array_to_string(missing, ' / '); end if;
end $$;
