-- 수집 확대 준비(대표 2026-12-14 「위치 검색 비용 절감과 수집 확대 준비」): 등록 입구가 공고마다 묻는 조회에 색인을 단다.
-- 표·칸·권한·데이터는 바꾸지 않는다(색인만 추가). 색인이 없으면 공고가 늘수록 등록 한 번마다 공고 표 전체를 읽는다.
-- ① 같은 출처 공고(중복·재수집·마감 갱신) ② 다른 출처 같은 공고(내용 열쇠) ③ 같은 건물 좌표 재사용(사업장 열쇠) ④ 같은 주소 글자 좌표 재사용.
create index if not exists listings_source_key_idx on public.listings ((attrs->>'source_key'));
create index if not exists listings_content_key_idx on public.listings ((attrs->>'content_key'));
create index if not exists listings_site_key_located_idx on public.listings ((attrs->>'site_key')) where lat is not null;
create index if not exists listings_address_located_idx on public.listings (address) where lat is not null;
