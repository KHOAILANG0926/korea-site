-- 운영 확인 SQL(읽기 전용): message_extension·chat_media_storage 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}'; c text;
begin
  foreach c in array array['kind','reply_to','meta','edited_at','deleted_at'] loop
    if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='messages' and column_name=c) then missing := missing || ('열 없음: messages.' || c); end if;
  end loop;
  foreach c in array array['edit_message(bigint,text,text)','delete_message(bigint)','respond_appointment(bigint,text)'] loop
    if to_regprocedure('public.' || c) is null then missing := missing || ('함수 없음: ' || c); end if;
    if has_function_privilege('anon', 'public.' || c, 'execute') then missing := missing || ('익명이 실행 가능: ' || c); end if;
  end loop;
  if has_table_privilege('authenticated', 'public.messages', 'update') or has_table_privilege('authenticated', 'public.messages', 'delete') then missing := missing || '회원이 메시지를 직접 수정·삭제할 수 있음(함수로만 해야 함)'::text; end if;
  if not exists (select 1 from pg_trigger where tgname = 'messages_check_extension') then missing := missing || '트리거 없음: messages_check_extension'::text; end if;
  if has_function_privilege('authenticated', 'public.claim_translation(bigint,text,uuid)', 'execute') then missing := missing || '회원이 번역 신청 직접 실행 가능'::text; end if;
  if position('for share' in pg_get_functiondef('public.claim_translation(bigint,text,uuid)'::regprocedure)) = 0 then missing := missing || '번역 신청이 메시지를 잠그지 않음'::text; end if;
  if to_regclass('storage.buckets') is not null then
    if not exists (select 1 from storage.buckets where id = 'chat-media' and public = false) then missing := missing || 'chat-media 버킷이 없거나 공개임'::text; end if;
    if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname in ('chat_media_read','chat_media_insert','chat_media_delete') having count(*) = 3) then missing := missing || 'chat-media 정책 3개가 없음'::text; end if;
  end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(메시지 확장): %', array_to_string(missing, ' / '); end if;
end $$;
