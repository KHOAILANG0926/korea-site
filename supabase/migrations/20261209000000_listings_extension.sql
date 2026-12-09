-- 등록물 확장 구조(기반 구축): ① 종류를 DB 목록에 묶지 않음(새 서비스 = 코드의 블록만 추가) ② 나라 ③ 서비스별 추가 칸(attrs).
-- 모두 기존 줄을 바꾸지 않는 추가·완화이며 데이터 삭제는 없다. 기존 줄은 country='' (미지정), attrs='{}'.
alter table public.listings drop constraint if exists listings_kind_check;
alter table public.listings add constraint listings_kind_check check (kind ~ '^[a-z][a-z0-9_]{1,30}$');
alter table public.listings add column if not exists country text not null default '' check (char_length(country) <= 8);
alter table public.listings add column if not exists attrs jsonb not null default '{}'::jsonb check (jsonb_typeof(attrs) = 'object' and pg_column_size(attrs) <= 8000);
create index if not exists listings_country_kind_idx on public.listings (country, kind, created_at desc);
-- 작성자는 자기 글의 나라·추가 칸을 고칠 수 있다(정책은 기존 listings_update 그대로: 본인 또는 관리자).
grant update (country, attrs) on public.listings to authenticated;
