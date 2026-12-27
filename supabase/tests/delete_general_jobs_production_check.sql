-- 운영 확인: 공공 기관 공고(고용24) 중 채용 대상 조건이 없는 일자리가 0건이어야 한다(수집 입구가 막음 — docs/INGEST.md).
-- 커뮤니티 글(Facebook)은 조건이 적혀 있지 않아도 받는다. 이 구분이 빠져 있어 Facebook 일자리가 쌓이자 뒤 점검까지 멈췄다(2026-12-27 qna 적용 때 85건).
do $$
declare general_left int; foreign_left int;
begin
  select count(*) into general_left from public.listings where kind = 'job' and (attrs ->> 'source_type' = 'official' or attrs ->> 'source' = 'work24') and not (attrs ? 'eligibility');
  select count(*) into foreign_left from public.listings where kind = 'job' and attrs ? 'eligibility';
  if general_left <> 0 then raise exception '채용 대상 조건 없는 공공 기관 일자리가 % 건 남음', general_left; end if;
  raise notice '조건 없는 공공 기관 일자리 0건 · 외국인 채용 표시 % 건', foreign_left;
end $$;
