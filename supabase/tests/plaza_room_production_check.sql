-- 운영 확인 SQL(읽기 전용): plaza_room 적용 뒤 실행. 어긋나면 예외.
do $$
begin
  if not exists (select 1 from public.threads where id = '00000000-0000-4000-8000-000000000b05' and kind = 'group' and ref = 'plaza' and created_by is null) then raise exception '운영 확인 실패(광장 대화방): 방이 없거나 방장이 있음'; end if;
  if pg_get_functiondef('public.on_message_created()'::regprocedure) not like '%00000000-0000-4000-8000-000000000b05%' or pg_get_functiondef('public.push_targets(bigint,uuid)'::regprocedure) not like '%00000000-0000-4000-8000-000000000b05%' then raise exception '운영 확인 실패(광장 대화방): 알림 제외가 빠짐'; end if;
  if has_function_privilege('authenticated', 'public.push_targets(bigint,uuid)', 'execute') then raise exception '운영 확인 실패(광장 대화방): 회원이 보내기 함수를 실행할 수 있음'; end if;
end $$;
