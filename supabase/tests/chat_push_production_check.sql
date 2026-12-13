-- 운영 확인 SQL(읽기 전용): chat_push 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.push_subscriptions') is null or to_regclass('public.push_sent') is null then missing := missing || '표 없음: push_subscriptions/push_sent'::text; end if;
  if to_regprocedure('public.push_targets(bigint,uuid)') is null or to_regprocedure('public.push_drop(text)') is null or to_regprocedure('public.save_push_subscription(text,text,text)') is null then missing := missing || '푸시 함수 없음'::text; end if;
  if exists (select 1 from pg_class where oid in (to_regclass('public.push_subscriptions'), to_regclass('public.push_sent')) and not relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if has_function_privilege('authenticated', 'public.push_targets(bigint,uuid)', 'execute') or has_function_privilege('anon', 'public.push_targets(bigint,uuid)', 'execute') or has_function_privilege('authenticated', 'public.push_drop(text)', 'execute') then missing := missing || '회원이 푸시 보내기 함수 실행 가능(서버 전용이어야 함)'::text; end if;
  if has_function_privilege('anon', 'public.save_push_subscription(text,text,text)', 'execute') then missing := missing || '익명이 구독 저장 가능'::text; end if;
  if has_table_privilege('authenticated', 'public.push_subscriptions', 'insert') or has_table_privilege('authenticated', 'public.push_subscriptions', 'update') or has_table_privilege('anon', 'public.push_subscriptions', 'select') or has_table_privilege('authenticated', 'public.push_sent', 'select') then missing := missing || '푸시 표 권한 과다'::text; end if;
  if has_function_privilege('authenticated', 'public.message_notice_text(public.messages)', 'execute') then missing := missing || '알림 문구 함수가 회원에게 열림'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(푸시): %', array_to_string(missing, ' / '); end if;
end $$;
