-- 일반 공고 삭제(대표 지시 2026-12-20 "외국인 채용 표시 있는 거 빼고 다 삭제해"): 한국에 있는 베트남 사람 대상 사이트라
-- 원문에 채용 대상 조건(베트남인·베트남어·외국인·고용허가제·비자)이 없는 수집 일자리를 실제로 지운다(되살릴 수 없음 — 대표 확인).
-- 대상: 수집 공고(attrs.source 있음) 중 kind='job' 이고 attrs.eligibility 가 없는 줄(2026-12-20 조회 322건: 보임 64 · 숨김 258, 전부 고용24). 외국인 채용 표시가 있는 28건은 남긴다.
-- 연결: listing_applications 는 함께 지워짐(cascade), admin_actions.listing_id 는 비워짐(set null). 같은 공고가 다시 들어오지 않게 수집 입구(api/_lib/ingest.js)도 같은 PR에서 막는다.
delete from public.listings
where kind = 'job'
  and attrs ? 'source'
  and not (attrs ? 'eligibility');
