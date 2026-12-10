-- 회원가입 정보 확장(공통 회원 = profiles 한 곳). 기존 열·데이터는 그대로, 열만 추가한다(파괴 없음).
-- 국적(선택)·사진 주소(선택)·휴대전화(선택, 인증 전 저장만)·약관 동의 시각. 사는 나라=country, 사용 언어=language는 이미 있다.
alter table public.profiles
  add column if not exists nationality text check (nationality is null or length(nationality) between 2 and 3),
  add column if not exists avatar_url text check (avatar_url is null or length(avatar_url) <= 500),
  add column if not exists phone text check (phone is null or length(phone) <= 30),
  add column if not exists terms_accepted_at timestamptz;

grant update (nationality, avatar_url, phone, terms_accepted_at) on public.profiles to authenticated;

-- 가입 때 보낸 정보(메타데이터)를 프로필에 넣는다. 형식이 틀리면 기본값을 써서 가입 자체는 막지 않는다. Google 가입은 이름·사진만 오므로 약관은 첫 로그인 때 받는다.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, nickname, country, language, nationality, phone, avatar_url, terms_accepted_at)
  values (
    new.id,
    left(btrim(coalesce(nullif(m ->> 'nickname', ''), nullif(m ->> 'full_name', ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'user')), 40),
    case when length(m ->> 'country') between 2 and 3 then upper(m ->> 'country') else 'KR' end,
    case when m ->> 'language' in ('ko', 'vi', 'en') then m ->> 'language' else 'ko' end,
    case when length(m ->> 'nationality') between 2 and 3 then upper(m ->> 'nationality') else null end,
    nullif(left(btrim(coalesce(m ->> 'phone', '')), 30), ''),
    case when length(coalesce(m ->> 'avatar_url', m ->> 'picture', '')) between 1 and 500 then coalesce(m ->> 'avatar_url', m ->> 'picture') else null end,
    case when m ->> 'terms' = 'true' then now() else null end
  );
  return new;
end $$;
