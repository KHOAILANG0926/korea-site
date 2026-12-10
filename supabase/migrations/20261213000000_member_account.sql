-- 계정 관리: 마케팅 수신 동의(선택, 기본 거부) + 본인 계정 삭제(본인만, 마지막 관리자는 불가).
alter table public.profiles add column if not exists marketing_opt_in boolean not null default false;
grant update (marketing_opt_in) on public.profiles to authenticated;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, nickname, country, language, nationality, phone, avatar_url, terms_accepted_at, marketing_opt_in)
  values (
    new.id,
    left(btrim(coalesce(nullif(m ->> 'nickname', ''), nullif(m ->> 'full_name', ''), nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'user')), 40),
    case when length(m ->> 'country') between 2 and 3 then upper(m ->> 'country') else 'KR' end,
    case when m ->> 'language' in ('ko', 'vi', 'en') then m ->> 'language' else 'ko' end,
    case when length(m ->> 'nationality') between 2 and 3 then upper(m ->> 'nationality') else null end,
    nullif(left(btrim(coalesce(m ->> 'phone', '')), 30), ''),
    case when length(coalesce(m ->> 'avatar_url', m ->> 'picture', '')) between 1 and 500 then coalesce(m ->> 'avatar_url', m ->> 'picture') else null end,
    case when m ->> 'terms' = 'true' then now() else null end,
    coalesce(m ->> 'marketing' = 'true', false)
  );
  return new;
end $$;

-- 본인 계정 삭제: 로그인 계정(auth.users)을 지우면 프로필·대화·등록물 등 본인 자료가 모두 함께 지워진다(연결된 표가 전부 on delete cascade/set null).
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') and (select count(*) from public.profiles where role = 'admin') <= 1 then
    raise exception 'forbidden: last_admin';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
