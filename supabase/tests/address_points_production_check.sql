-- 운영 확인 SQL(읽기 전용): address_points 적용 뒤 실행. 표·RLS·공개 차단·처음 채우기가 빠지면 예외.
do $$
declare missing text[] := '{}';
begin
  if to_regclass('public.address_points') is null then raise exception '운영 확인 실패(주소 DB): 표 없음'; end if;
  if not exists (select 1 from pg_class where oid = 'public.address_points'::regclass and relrowsecurity) then missing := missing || 'RLS 꺼짐'::text; end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'address_points') then missing := missing || '공개 규칙이 있음'::text; end if;
  if has_table_privilege('anon', 'public.address_points', 'select') or has_table_privilege('authenticated', 'public.address_points', 'select') then missing := missing || '회원·비회원이 읽을 수 있음'::text; end if;
  if exists (select 1 from public.address_points where source not in ('kakao', 'google') or jsonb_array_length(history) = 0) then missing := missing || '최초 출처·이력이 빠진 줄'::text; end if;
  if exists (select 1 from public.address_points where history @> '[{"event":"imported"}]' and source <> 'google') then missing := missing || '옮긴 공고 좌표의 출처가 google이 아님'::text; end if;
  if exists (select 1 from public.listings where lat is not null and coalesce(address, '') <> '' and attrs ? 'geo')
     and not exists (select 1 from public.address_points) then missing := missing || '처음 채우기 안 됨'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(주소 DB): %', array_to_string(missing, ' / '); end if;
end $$;
