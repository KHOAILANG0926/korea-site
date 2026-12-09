-- 운영 확인 SQL(읽기 전용): 마이그레이션 적용 뒤 자동 실행. 하나라도 어긋나면 예외로 실패한다.
do $$
declare t text; missing text[] := '{}';
begin
  foreach t in array array['profiles','blocks','characters','threads','thread_members','messages','friends','reports','listings','favorites','notices'] loop
    if to_regclass('public.' || t) is null then missing := missing || ('표 없음: ' || t); continue; end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || t)) then missing := missing || ('RLS 꺼짐: ' || t); end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='listings' and column_name='country') then missing := missing || '칸 없음: listings.country'; end if;
  if not exists (select 1 from information_schema.columns where table_schema='public' and table_name='listings' and column_name='attrs') then missing := missing || '칸 없음: listings.attrs'; end if;
  if to_regprocedure('public.open_direct(uuid,text,text)') is null then missing := missing || '함수 없음: open_direct'; end if;
  if to_regprocedure('public.create_room(text)') is null then missing := missing || '함수 없음: create_room'; end if;
  if not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'realtime' and c.relname = 'messages' and c.relrowsecurity) then missing := missing || 'realtime.messages RLS 꺼짐'; end if;
  if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'rt_topic_read') then missing := missing || '실시간 접근 정책 없음: rt_topic_read'; end if;
  if exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT','UPDATE','DELETE') ) then missing := missing || '익명 쓰기 권한이 있음'; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패: %', array_to_string(missing, ' / '); end if;
end $$;
