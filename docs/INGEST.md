# 수집 → 등록 과정 (페이스북 등 모든 출처 공통)

흐름: **수집기(노트북·Actions) → `scripts/crawl/send.mjs` → `POST /api/ingest` → `listings`**. 등록 입구는 `api/ingest.js` 한 곳, 변환·중복·제외 판정은 `api/_lib/ingest.js` 한 곳이다. 출처가 늘어도 수집기만 바꾸고 이 둘은 그대로 둔다.

## 수집기가 만들어 보내는 항목(JSON 배열 또는 한 줄에 하나인 JSONL)
`{ "source": "facebook", "source_id": "글 번호", "text": "원문", "region": "인천", "price": "월 250만원", "company": "회사", "contact": "010-…", "kind": "job" }`
- 필수: `source`(영문 소문자), `source_id`(그 출처의 글 번호), `text`(10자 이상). 나머지는 선택, `kind` 기본 `job`.
- 원문 주소(URL)는 보내지 않는다(받지도 저장하지도 않음). 내부 확인·갱신용으로 출처 이름과 글 번호는 보존한다(`attrs.source`·`attrs.source_id`). 수집 당시 원문은 `description`, 추출 결과는 `attrs.extracted`, 수집 시각은 `attrs.collected_at`에 따로 남는다.
- 연락처(전화·이메일·메신저)가 글이나 `contact`에 없으면 제외한다(JOBI 공개 기준과 같음).
- 같은 `source`+`source_id`는 한 번만 등록된다(이미 등록된 글은 `already_registered`로 센다).

## 실행(노트북)
```
수집기 | INGEST_TOKEN=열쇠 node scripts/crawl/send.mjs
```
(파일을 남기지 않는 파이프 방식을 권장. 파일 경로를 줘도 된다.)
결과: `받음 N건 → 등록 N건(공개 N·숨김 N), 출처 마감 N건, 원문 바뀜 N건, 제외 {이유: 건수}` 한 줄. 열쇠는 파일·저장소에 적지 않고 실행할 때만 환경변수로 준다.

## 실행(GitHub Actions — 열쇠를 아는 사람이 없어도 됨)
`scripts/crawl/items/<이름>.json`(위 항목 모양의 배열)을 master에 넣고 `ingest-send` 워크플로를 수동 실행(입력 `name` = 파일 이름)한다. 수집 열쇠는 `ingest-setup`이 배포 열쇠로 만든 값(`scripts/ops/ingest-token.mjs`)이라 워크플로가 같은 값을 다시 만들어 같은 `send.mjs`로 보낸다(Vercel Sensitive 변수는 값을 읽을 수 없어 이 방식, 값은 출력하지 않음). 401이면 `ingest-setup` 실행 → 재배포가 먼저다. 결과 한 줄은 실행 요약에 남는다.

## 대표님 설정(1회)
`ingest-setup` 워크플로를 한 번 실행한다(입력 `owner_id` = 관리자 프로필 id) → 재배포. Vercel 운영 변수 `INGEST_TOKEN`(배포 열쇠로 만든 값 — 사람이 알 필요 없음)·`INGEST_OWNER_ID`가 들어간다. `SUPABASE_SERVICE_ROLE_KEY`는 이미 있음. 노트북에서 직접 보내려면 대표가 Vercel의 `INGEST_TOKEN`을 원하는 값으로 바꾸면 되지만, 그러면 `ingest-send`는 401이 된다(둘 중 하나만).

## 등록 상태
수집 글은 입구에서 한 번에 처리한다: ① 판독(`api/_lib/read.js`: 회사·주소·급여, 수집기가 넘긴 값이 우선, 못 읽으면 비움) ② 위치 확인(`api/_lib/geocode.js`, 회원 화면 `api/geocode.js`와 공용, Google 건물·업체·번지 수준만) ③ 공개 판정: 회사·급여·연락처가 있고 주소가 좌표로 확인된 글만 **공개**, 아니면 **숨김**+이유(`attrs.review`: no_company·no_price·no_address·location_not_found 등). 숨긴 글은 관리자 화면 복구로만 공개한다. 판독은 규칙 기반이라 한국어 글머리표(`회사명:`·`근무지:`·`월급`)만 읽는다(AI 판독은 후속, 키·비용 결정 필요).

## 수집원·원문·지원 방식 (2026-12-14, 작업 그룹 #120)
- 수집원 목록 `api/_lib/sources.js` 한 곳: 출처 이름 → 이름표·종류(official 공공 기관 / community 커뮤니티)·지원 방식. 지금 목록 = work24(고용24, official)·facebook(community). 새 출처는 여기 한 줄 더하는 PR로만 늘린다. 목록에 없는 출처의 글은 버리지 않고 숨김+`unknown_source`.
- 원문: `description`(수집 당시 원문)·`attrs.raw_hash`(원문 지문). 같은 글이 다시 오면 지문을 비교해 바뀐 건수만 결과에 알린다(`changed`, 자동으로 덮어쓰지 않음).
- 지원 방식 `attrs.apply = { method: 'contact', channels: [phone·email·kakao·zalo] }` — 공고에 적힌 연락처로 직접. 수집 글은 우리 간편 지원 대상이 아니다(DB external_listing). 링크는 만들지 않는다.

## 중복·마감·허위 방지 (2026-12-14)
- 중복: 같은 출처+글 번호(source_key), 다른 출처 같은 글(content_key), 묶음 안 중복 — 기존 그대로.
- 마감: 이미 마감된 글은 등록 안 함 / 재수집 때 원문 마감일 반영 / **출처에서 마감·삭제된 글**은 수집기가 `{source, source_id, status: 'closed'}`를 보내면 입구가 마감 처리(지우지 않음, 결과 `closed`) / 마감이 지나면 DB 공개 규칙(RLS)이 목록에서 뺀다.
- 허위 의심 `api/_lib/trust.js`: 지원자에게 돈을 먼저 내게 함(suspect_fee)·통장·카드 대여(suspect_account)·현금 수거·전달(suspect_cash)·신분증·비밀번호 먼저 요구(suspect_identity) — 한·베 문구. 걸리면 숨김+이유(지우지 않음, 관리자가 원문 보고 공개 가능). JOBI '수수료·보증금 받는 소개소 수집 안 함'을 한국 상황에 맞춘 것.

## 기업·공고 신뢰도 (2026-12-14)
- `attrs.trust = { level, signals, biz_number? }` — 확인된 사실만: 공공 기관 출처·회사 이름·사업자등록번호 검증 숫자·좌표 확인·유선 전화·마감일 적힘. high = 공공 기관 + 회사 + 좌표 / low = 의심 문구·회사 없음·사업자번호 틀림·목록 밖 출처 / 그 밖 normal.
- 이용자 화면에는 아직 보이지 않는다(표시 여부·방식은 대표 결정). 관리자 등록물 관리에 출처·신뢰도·숨김 이유가 보인다.
- 국세청 사업자 상태 조회(휴·폐업) 같은 외부 확인은 새 열쇠가 필요해 하지 않았다(대표 결정 사항).

## 흐름 검증
- `scripts/crawl/ingest-flow.test.ts`: 수집 → 등록·공개 → 재수집(중복·원문 바뀜) → 출처 마감 → 목록에서 빠짐, 이미 마감·허위 의심·목록 밖 출처 숨김을 운영 DB 없이 한 번에 확인. 마감 뒤 비공개 규칙 자체는 `supabase/tests/listing_applications.pglite.test.mjs`.
- 운영 실제 수집 가동(`ingest-send` 실행·정기 수집)은 대표 승인 뒤.

## 고용24 수집기·신규 공고 탐색
- `scripts/crawl/work24.mjs`: 번호를 주면 그 공고, `--discover`면 최신 등록순 목록(최대 5쪽·50건, 요청 사이 1.5초)에서 고용24 직접 등록 번호만 모아 상세를 읽는다. 다른 정보제공처 글(KJ…·KEC… 등)은 뺀다. 한 건 읽기 실패는 기록하고 다음 건으로. 원문 주소는 항목에 넣지 않는다.
- 이미 등록된 공고는 등록 입구가 출처 번호로 가린다(다시 만들지 않음, 원문이 바뀌면 `changed`로 셈).
- 모집 기간: 날짜는 마감일, '상시 채용·상시 모집'만 상시, '채용시까지·충원시까지' 같은 다른 글자는 상시로 바꾸지 않고 원문 글자(`attrs.period_text`)로 보존·표시한다(대표 지시 2026-12-14).
- `work24-collect` 워크플로(수동만, schedule 없음): `send=false`(기본)면 읽은 결과 표만 실행 요약에 남기고 운영에 보내지 않는다. `send=true`는 대표 승인 뒤에만.

## 알려진 한계
- 다른 출처의 같은 공고 중복 판정: 대표 연락처 + 회사 + 근무지역 + 제목 앞부분 열쇠(`attrs.content_key`)가 모두 같을 때만 한 건으로 본다. 회사나 지역을 모르면 열쇠를 만들지 않아 합치지 않는다(같은 담당자의 다른 근무지·직종을 잃지 않기 위해). 판독 단계가 회사·지역을 채우면 중복 판정 범위가 넓어진다.
- 회사·급여·근무지·직무 판독/검증, 위치 확인은 미구현 — 이 단계는 '단순 등록 입구'이며 완성된 자동 수집 시스템이 아님.
- 실서버 등록 확인은 환경변수 입력 뒤에 한다(미확인). 이미지 수집은 이번 범위 밖.

<!-- 승인 판정 장치 시험: 문서 한 줄 (자동 병합 확인용) -->

## 채용 대상 조건(국적·외국인·비자)
- 판독 한 곳: `src/platform/listings/eligibilityRead.mjs`(등록 입구와 화면이 같이 씀). 원문에 적힌 것만 읽는다 — 베트남인·베트남 국적 채용(`vietnamese`), 베트남어 능력 요구(`lang_vi` — 언어 조건이지 국적 조건이 아니다: '베트남어 가능자'는 한국인도 해당, '베트남 고객·법인·공장' 같은 사업 문구는 어느 쪽도 아님), 외국인 채용 가능·결혼이민자·다문화·외국 국적 동포·고용허가제(`foreigner`, 고용허가제는 `eps`), 한국 국적·내국인만·외국인 불가(`korean_only`), 비자(E-9·H-2·F-2·F-4·F-5·F-6 등, 건물 호수는 제외). 안 적히면 일반 공고(칸 없음). 근거 원문 줄은 `attrs.eligibility.evidence`.
- 비자가 적히면 기존 비자 칸(`attrs.visa`, 목록 고르기 칸)에도 같은 값.
- 노출: 빼는 공고 없이 순서만 — 베트남인 채용 > 베트남어 능력 > 내 비자와 맞음(고용허가제는 E-9·H-2와 맞음) > 외국인 가능 > 일반 > 한국 국적 필요(한국 국적 구직자에게는 일반과 같음). 같은 점수는 최신순. 사용자가 고른 검색어·지역·칸·'내 주변'이 먼저 걸린다. 목록·메인 인기 목록이 같은 함수(`rankByEligibility`). 목록 조회는 서버에서 지역(`city`)으로 거른 최신 100건 + 우선 공고 100건(첫 쪽만)을 받고, '더보기'로 다음 100건씩 받는다(`ListingQuery.page`).
- 위치 확인 재사용: 같은 묶음의 같은 사업장은 한 번만 검색하고, 우리 공고 중 같은 건물(도로명주소 건물 열쇠 `attrs.site_key`, `api/_lib/siteKey.js`)이나 같은 주소 글자에 확정 좌표가 있으면 검색 없이 그 좌표를 쓴다 — Google 약관(임시 저장 30일)대로 Google이 좌표를 준 지 30일 안인 좌표만(`attrs.geo_at` — 재사용한 공고는 원본 시각을 물려받아 재사용이 30일을 늘리지 않음, `attrs.geo` = search/reused, 응답 `located`). 다른 건물·비슷한 주소는 합치지 않는다.
- 수집 계획·비용: `docs/ops/work24-collection-plan.md`.
