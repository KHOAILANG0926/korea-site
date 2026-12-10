-- 등록물 검색: 베트남어 성조·대소문자를 무시하고 띄어쓰기로 나눈 낱말이 모두 들어 있으면 찾는다(예: 'ha noi' → 'Hà Nội').
-- 기존 구조 변경은 칸 1개 추가뿐이다. 값은 트리거가 제목·설명·도시에서 만든다.
create or replace function public.fold_text(t text) returns text language sql immutable as $$
  select translate(lower(normalize(coalesce(t, ''), NFC)), 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd')
$$;
alter table public.listings add column if not exists search_text text not null default '';
create or replace function public.listings_set_search_text() returns trigger language plpgsql as $$
begin
  new.search_text := public.fold_text(new.title || ' ' || new.description || ' ' || new.city);
  return new;
end $$;
drop trigger if exists trg_listings_search_text on public.listings;
create trigger trg_listings_search_text before insert or update of title, description, city on public.listings
  for each row execute function public.listings_set_search_text();
update public.listings set title = title;
