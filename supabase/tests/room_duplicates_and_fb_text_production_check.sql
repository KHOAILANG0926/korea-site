-- 운영 확인 SQL(읽기 전용): 휴지통에 넣은 글은 반드시 숨김이어야 한다(관리자가 되살린 글은 표시가 없어지므로 걸리지 않는다).
do $$
declare n int;
begin
  select count(*) into n from public.listings where attrs ? 'trashed' and not hidden;
  if n <> 0 then raise exception '휴지통 표시가 있는데 공개 중인 글 % 건', n; end if;
end $$;
