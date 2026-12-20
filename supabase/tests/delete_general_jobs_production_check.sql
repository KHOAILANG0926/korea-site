-- 병합 뒤 운영 확인: 채용 대상 조건이 없는 수집 일자리가 0건이어야 한다(수집 입구가 막으므로 이후에도 0건).
do $$
declare general_left int; foreign_left int;
begin
  select count(*) into general_left from public.listings where kind = 'job' and attrs ? 'source' and not (attrs ? 'eligibility');
  select count(*) into foreign_left from public.listings where kind = 'job' and attrs ? 'eligibility';
  if general_left <> 0 then raise exception '채용 대상 조건 없는 수집 일자리가 % 건 남음', general_left; end if;
  raise notice '일반 수집 일자리 0건 · 외국인 채용 표시 % 건', foreign_left;
end $$;
