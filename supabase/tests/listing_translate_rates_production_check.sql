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
  if to_regprocedure('public.save_exchange_rates(jsonb,text)') is null or has_function_privilege('anon', 'public.save_exchange_rates(jsonb,text)', 'execute') or has_function_privilege('authenticated', 'public.save_exchange_rates(jsonb,text)', 'execute') then missing := missing || '환율 저장 함수 없음 또는 회원·익명 실행 가능'::text; end if;
  if to_regprocedure('public.admin_set_rate(text,numeric,text)') is not null then missing := missing || '수동 환율 입력 함수가 남아 있음'::text; end if;
  if to_regclass('public.ai_budget_holds') is null or to_regclass('public.ai_budget_settings') is null or to_regclass('public.translate_request_counts') is null then missing := missing || '표 없음: AI 예산·요청 횟수'::text; end if;
  if exists (select 1 from pg_class where oid in (to_regclass('public.ai_budget_holds'), to_regclass('public.ai_budget_settings'), to_regclass('public.translate_request_counts')) and not relrowsecurity) then missing := missing || 'RLS 꺼짐(예산·횟수)'::text; end if;
  if (select monthly_cap_micro_usd from public.ai_budget_settings) is distinct from 100000000 then missing := missing || 'AI 월 예산 한도가 $100이 아님'::text; end if;
  if to_regprocedure('public.ai_budget_reserve(text,bigint)') is null or to_regprocedure('public.ai_budget_settle(uuid,boolean)') is null or to_regprocedure('public.ai_budget_month_used()') is null or to_regprocedure('public.translate_request_hit(text,integer,integer)') is null then missing := missing || '예산·횟수 함수 없음'::text; end if;
  if has_function_privilege('anon', 'public.ai_budget_reserve(text,bigint)', 'execute') or has_function_privilege('authenticated', 'public.ai_budget_reserve(text,bigint)', 'execute') or has_function_privilege('authenticated', 'public.ai_budget_settle(uuid,boolean)', 'execute') or has_function_privilege('anon', 'public.ai_budget_month_used()', 'execute') or has_function_privilege('anon', 'public.translate_request_hit(text,integer,integer)', 'execute') then missing := missing || '회원·익명이 예산·횟수 함수 실행 가능(서버 전용이어야 함)'::text; end if;
  if has_table_privilege('anon', 'public.ai_budget_holds', 'select') or has_table_privilege('authenticated', 'public.ai_budget_holds', 'select') or has_table_privilege('anon', 'public.translate_request_counts', 'select') then missing := missing || '예산·횟수 표를 회원·익명이 읽음'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(번역 저장·환율): %', array_to_string(missing, ' / '); end if;
end $$;
