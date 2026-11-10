-- 상태: 준비만 (운영 DB 적용 안 함). Lee 확인 후 supabase/migrations/ 로 옮겨 자동 적용 경로로 반영한다.
-- 위치: Việc gần Bạn(jobi-app)과 같은 Supabase, 이 사이트 전용 ks_ 표로 분리 (같은 회원 auth.users, 나중에 ks_ 표만 떼어낼 수 있게).
-- 원칙: 나라·언어는 값(host_country, lang)으로, 개인정보는 최소(실명·연락처 받지 않음).

begin;

create table if not exists public.ks_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 20),
  gender text not null check (gender in ('nam','nu')),
  nationality text not null,
  visa text not null default 'NONE',
  region text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists ks_profiles_nickname_uq on public.ks_profiles (lower(nickname));

create table if not exists public.ks_posts (
  id bigint generated always as identity primary key,
  author_id uuid not null references public.ks_profiles(user_id) on delete cascade,
  topic text not null check (topic in ('cong-viec','doi-cong-ty','visa','cuoc-song','hoi-dap')),
  title text not null check (char_length(title) between 4 and 100),
  body text not null check (char_length(body) >= 4),
  lang text not null default 'vi',
  host_country text not null default 'KR',
  hidden boolean not null default false, -- 신고·자동 검사로 숨김(삭제 아님)
  created_at timestamptz not null default now()
);

create table if not exists public.ks_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.ks_posts(id) on delete cascade,
  author_id uuid not null references public.ks_profiles(user_id) on delete cascade,
  body text not null check (char_length(body) >= 1),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.ks_companies (
  id bigint generated always as identity primary key,
  name text not null,
  region text not null,
  industry text,
  host_country text not null default 'KR',
  created_at timestamptz not null default now()
);
-- 같은 이름+지역은 한 회사로 모은다(회사별로 이야기가 쌓이게)
create unique index if not exists ks_companies_name_region_uq on public.ks_companies (host_country, lower(name), lower(region));

create table if not exists public.ks_reviews (
  id bigint generated always as identity primary key,
  company_id bigint not null references public.ks_companies(id) on delete cascade,
  author_id uuid not null references public.ks_profiles(user_id) on delete cascade,
  author_visa text not null, -- 쓴 당시 비자 보관
  monthly_pay_manwon int check (monthly_pay_manwon between 0 and 2000),
  overtime text check (overtime in ('it','vua','nhieu')),
  dorm boolean,
  vietnamese_count int check (vietnamese_count >= 0),
  body text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.ks_jobs (
  id bigint generated always as identity primary key,
  company_name text not null,
  title text not null,
  region text not null,
  pay text,
  visas text[] not null default '{}', -- 지원 가능 비자. E-9·E-8은 넣지 않는다(정부 배정)
  korean_level text,
  host_country text not null default 'KR',
  source_text text, -- 원문 보관(비공개 열은 화면 조회에서 빼기)
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (not ('E-9' = any(visas) or 'E-8' = any(visas)))
);

-- 권한: 읽기는 누구나(숨김 제외), 쓰기는 로그인한 본인만. 삭제는 하지 않고 hidden으로.
alter table public.ks_profiles enable row level security;
alter table public.ks_posts enable row level security;
alter table public.ks_comments enable row level security;
alter table public.ks_companies enable row level security;
alter table public.ks_reviews enable row level security;
alter table public.ks_jobs enable row level security;

create policy ks_profiles_read on public.ks_profiles for select using (true);
create policy ks_profiles_own on public.ks_profiles for insert with check (auth.uid() = user_id);
create policy ks_profiles_own_upd on public.ks_profiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy ks_posts_read on public.ks_posts for select using (not hidden);
create policy ks_posts_write on public.ks_posts for insert with check (auth.uid() = author_id);

create policy ks_comments_read on public.ks_comments for select using (not hidden);
create policy ks_comments_write on public.ks_comments for insert with check (auth.uid() = author_id);

create policy ks_companies_read on public.ks_companies for select using (true);
create policy ks_companies_write on public.ks_companies for insert with check (auth.uid() is not null);

create policy ks_reviews_read on public.ks_reviews for select using (not hidden);
create policy ks_reviews_write on public.ks_reviews for insert with check (auth.uid() = author_id);

create policy ks_jobs_read on public.ks_jobs for select using (active);
-- 일자리 등록은 수집 장치(서버 열쇠)만. 일반 회원 쓰기 정책 없음.

commit;
