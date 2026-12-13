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
결과: `받음 N건 → 등록 N건(공개 N·숨김 N), 제외 {이유: 건수}` 한 줄. 열쇠는 파일·저장소에 적지 않고 실행할 때만 환경변수로 준다.

## 실행(GitHub Actions — 열쇠를 아는 사람이 없어도 됨)
`scripts/crawl/items/<이름>.json`(위 항목 모양의 배열)을 넣은 PR이 병합되면 승인 게이트가 `ingest-send`를 바로 부른다(파일마다 한 번, 입력 `name` = 파일 이름 — 다시 보낼 때만 수동 실행). 수집 열쇠는 `ingest-setup`이 배포 열쇠로 만든 값(`scripts/ops/ingest-token.mjs`)이라 워크플로가 같은 값을 다시 만들어 같은 `send.mjs`로 보낸다(Vercel Sensitive 변수는 값을 읽을 수 없어 이 방식, 값은 출력하지 않음). 401이면 `ingest-setup` 실행 → 재배포가 먼저다. 결과 한 줄은 실행 요약에 남는다.

## 대표님 설정(1회)
`ingest-setup` 워크플로를 한 번 실행한다(입력 `owner_id` = 관리자 프로필 id) → 재배포. Vercel 운영 변수 `INGEST_TOKEN`(배포 열쇠로 만든 값 — 사람이 알 필요 없음)·`INGEST_OWNER_ID`가 들어간다. `SUPABASE_SERVICE_ROLE_KEY`는 이미 있음. 노트북에서 직접 보내려면 대표가 Vercel의 `INGEST_TOKEN`을 원하는 값으로 바꾸면 되지만, 그러면 `ingest-send`는 401이 된다(둘 중 하나만).

## 등록 상태
수집 글은 입구에서 한 번에 처리한다: ① 판독(`api/_lib/read.js`: 회사·주소·급여, 수집기가 넘긴 값이 우선, 못 읽으면 비움) ② 위치 확인(`api/_lib/geocode.js`, 회원 화면 `api/geocode.js`와 공용, Google 건물·업체·번지 수준만) ③ 공개 판정: 회사·급여·연락처가 있고 주소가 좌표로 확인된 글만 **공개**, 아니면 **숨김**+이유(`attrs.review`: no_company·no_price·no_address·location_not_found 등). 숨긴 글은 관리자 화면 복구로만 공개한다. 판독은 규칙 기반이라 한국어 글머리표(`회사명:`·`근무지:`·`월급`)만 읽는다(AI 판독은 후속, 키·비용 결정 필요).

## 알려진 한계
- 다른 출처의 같은 공고 중복 판정: 대표 연락처 + 회사 + 근무지역 + 제목 앞부분 열쇠(`attrs.content_key`)가 모두 같을 때만 한 건으로 본다. 회사나 지역을 모르면 열쇠를 만들지 않아 합치지 않는다(같은 담당자의 다른 근무지·직종을 잃지 않기 위해). 판독 단계가 회사·지역을 채우면 중복 판정 범위가 넓어진다.
- 회사·급여·근무지·직무 판독/검증, 위치 확인은 미구현 — 이 단계는 '단순 등록 입구'이며 완성된 자동 수집 시스템이 아님.
- 실서버 등록 확인은 환경변수 입력 뒤에 한다(미확인). 이미지 수집은 이번 범위 밖.

<!-- 승인 판정 장치 시험: 문서 한 줄 (자동 병합 확인용) -->
