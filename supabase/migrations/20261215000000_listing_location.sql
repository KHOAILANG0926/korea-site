-- 등록물 위치: 주소 글자 + 좌표(둘 다 선택). 좌표는 위도·경도가 함께 있어야 하고 범위를 지켜야 한다. 기존 줄은 그대로(빈 값).
alter table public.listings add column if not exists address text not null default '' check (char_length(address) <= 200);
alter table public.listings add column if not exists lat double precision check (lat between -90 and 90);
alter table public.listings add column if not exists lng double precision check (lng between -180 and 180);
alter table public.listings add constraint listings_latlng_pair check ((lat is null) = (lng is null));
grant update (address, lat, lng) on public.listings to authenticated;
