-- 운영 확인 SQL(읽기 전용): room_members 적용 뒤 실행. 어긋나면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.room_bans') is null then missing := missing || '표 없음: room_bans'::text; end if;
  if to_regprocedure('public.kick_member(uuid,uuid)') is null then missing := missing || '함수 없음: kick_member'::text; end if;
  if to_regprocedure('public.invite_to_room(uuid,uuid)') is null then missing := missing || '함수 없음: invite_to_room'::text; end if;
  if exists (select 1 from pg_class where oid = to_regclass('public.room_bans') and not relrowsecurity) then missing := missing || 'RLS 꺼짐: room_bans'::text; end if;
  if has_table_privilege('authenticated', 'public.room_bans', 'insert') or has_table_privilege('authenticated', 'public.room_bans', 'update') or has_table_privilege('authenticated', 'public.room_bans', 'delete') or has_table_privilege('anon', 'public.room_bans', 'select') then missing := missing || '강퇴 기록 표 권한 과다'::text; end if;
  if has_function_privilege('anon', 'public.kick_member(uuid,uuid)', 'execute') or has_function_privilege('anon', 'public.invite_to_room(uuid,uuid)', 'execute') then missing := missing || '익명이 방 관리 함수 실행 가능'::text; end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'thread_members' and policyname = 'tm_join_group' and with_check ilike '%room_bans%') then missing := missing || '참여 정책에 강퇴 차단 없음'::text; end if;
  if not exists (select 1 from pg_trigger where tgname = 'thread_members_owner_handover' and tgrelid = 'public.thread_members'::regclass) then missing := missing || '트리거 없음: 방장 승계'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(대화방 관리): %', array_to_string(missing, ' / '); end if;
end $$;
