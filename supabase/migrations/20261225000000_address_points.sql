-- 우리 주소 좌표 DB(대표 2026-12-14 "베트남처럼 주소 데이터베이스를 따로 관리"): 수집 입구(api/ingest.js)가 카카오·Google로 찾은 건물 좌표를 쌓고,
-- 다음 수집부터는 외부 검색 없이 다시 쓴다. 기한 없이 보관·재사용(베트남 JOBI 데이터 축적·재사용 원칙과 같음, 대표 2026-11-27).
-- 열쇠(key) = 같은 건물 열쇠(api/_lib/siteKey.js — 시·도|시·군·구|도로명|건물번호) 또는 도로명주소 모양이 아니면 '@' + 주소 글자 그대로.
-- 공개 화면은 이 표를 읽지 않는다(서버 전용, RLS 켜고 공개 규칙 없음). 지우는 경로 없음.
create table if not exists public.address_points (
  key text primary key check (length(key) between 3 and 300),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  source text not null check (source in ('kakao', 'google', 'listing')),
  address text not null,
  created_at timestamptz not null default now()
);
alter table public.address_points enable row level security;
revoke all on public.address_points from public, anon, authenticated;
grant select, insert on public.address_points to service_role;

-- 처음 채우기: 수집 입구가 이미 건물 좌표로 확인한 우리 공고(attrs.geo가 있는 줄)의 좌표. 같은 열쇠는 먼저 확인된 것 하나.
insert into public.address_points (key, lat, lng, source, address, created_at)
select distinct on (k) k, lat, lng, 'listing', address, created_at
from (
  select coalesce(nullif(attrs->>'site_key', ''), '@' || address) k, lat, lng, address, created_at
  from public.listings
  where lat is not null and lng is not null and coalesce(address, '') <> '' and attrs ? 'geo'
) s
where length(k) between 3 and 300
order by k, created_at
on conflict (key) do nothing;
