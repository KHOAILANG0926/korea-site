-- 운영 확인 SQL(읽기 전용): listing_ingest_indexes 적용 뒤 실행. 색인이 없으면 예외.
do $$
declare missing text[] := '{}'; n text;
begin
  foreach n in array array['listings_source_key_idx', 'listings_content_key_idx', 'listings_site_key_located_idx', 'listings_address_located_idx'] loop
    if to_regclass('public.' || n) is null then missing := missing || n; end if;
  end loop;
  if not exists (select 1 from pg_class where oid = to_regclass('public.listings') and relrowsecurity) then missing := missing || '공고 표 RLS 꺼짐'::text; end if;
  if array_length(missing, 1) > 0 then raise exception '운영 확인 실패(수집 조회 색인): %', array_to_string(missing, ' / '); end if;
end $$;
