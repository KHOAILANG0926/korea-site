# WORK_LOG (최근 10개만, 장기 이력은 git)

## 2026-12-27 — 목록은 모두 아래 번호로 넘기기 (Claude)
- 요청: 대표 "휴대폰도 바꿔 줘", "방도 마찬가지야 전체적으로 하단에 번호로가"
- 변경: 폰 일자리 목록도 PC와 같이 한 쪽 8개 + ‹ 1 2 3 ›(같은 `Pager`·같은 쪽 계산). 방(8개)·중고·상점(12개)도 PC·폰 모두 번호로. '더보기' 단추는 없앰
- 해당 없는 곳: 병원·질문/답변·꿀팁은 이미 번호가 있음

## 2026-12-27 — PC 일자리 목록 쪽 넘기기 (Claude)
- 요청: 대표 "하단이 너무 길어지네 옆으로 이동하는 걸로 바꾸자"(일자리 목록 화면 사진)
- 변경: PC 일자리는 한 쪽 8개 + 쪽 번호(‹ 1 2 3 ›). 100개를 넘으면 마지막 쪽의 ›가 이어 받음('더보기' 대신). 지도는 전체 그대로
- 합친 것: 병원 쪽 번호를 `platform/ui/Pager.tsx`·`pages.ts`로 옮겨 같이 씀
- 해당 없는 곳: 폰 일자리·방·중고·상점 목록(요청은 PC 일자리)

## 2026-12-27 — 관리자 회원 목록에 가입 날짜 (Claude)
- 요청: 대표 "우리 지금 신규 가입자 있나?" → "가입 날짜 넣기"
- 변경: 관리자 '회원'에 가입 날짜와 신규 가입자 수(오늘·최근 7일). 이미 받던 `created_at`만 씀(DB 변경 없음)
- 파일: `platform/admin/AdminPage.tsx`, `adminMessages.ts`, `e2e/flows.mjs`
- 남은 문제: 목록이 최근 200명까지라 7일에 200명이 넘으면 그 이상은 세지 못함

## 2026-12-27 중고거래에 올라간 식품 글 1건 마감
- 요청: 대표 "식품 빼고 글 내리기"
- 변경: 코코넛 글을 `ingest-send`로 마감(삭제 없음, `items/used-food-close-20261227.json`). 다음부터 안 올라오게 하는 기준은 jobi-app `korea_fb_survey.py`
- 검증: tsc·vitest·build

## 2026-12-27 방·숙소 글 받기
- 요청: 대표 "방하고 숙소도 진행하자"(일자리는 매일 그대로)
- 변경: 수집 입구가 Facebook 방 모임 글(`kind: room`)을 받음 — 보증금·월세·관리비·층·역 근처 위치·사진·연락처, 14일 자동 마감. 화면은 방 지도에 '역 근처' 안내, 카드에 역 이름
- 파일: `api/_lib/room.js`(새)·`api/_lib/ingest.js`·`api/ingest.js`·`api/close-old-jobs.js`·`src/platform/listings/*`·`src/blocks/living/messages.ts`
- 검증: tsc·vitest(`scripts/crawl/room.test.ts`)·build
- 첫 실행(2026-12-27): 모임 1곳에서 방 11건 공개. 화면 확인 뒤 층 표시를 '4' → '4층·Tầng 4'로 고침(`roomInfo.ts floorText`), PC 카드 사진이 세로 사진의 맨 위(휴대폰 상태 줄)만 보이던 것을 가운데로 고침(`theme.css .lv-list`), 같은 날 글은 사진 있는 것 먼저(`photoFirst`), 동네 버튼은 서울·인천처럼 시 하나로 묶음(`areaGroup`). 오늘까지 모임 2곳에서 34건
- 남은 문제: 없음

## 2026-12-27 — 광장 안 화면 다시 (Claude)
- 요청: 대표 "광장 … 너무 좀 깔끔하게 다시", "네모 칸이 무슨 의미인지 모르겠어"
- 변경: 색 바탕 네모 칸 → 메인과 같은 광장 그림(부품을 `platform/ui`로 옮겨 같이 씀), 내 정보는 한 줄(누르면 고침), 대화방·접속자 두 칸. 기능은 그대로
- 파일: `src/blocks/plaza/screens.tsx`, `theme.css`, `messages.ts`, `designAssets.ts`(안 쓰는 광장 배경 자리 삭제)
- 검증: tsc·경계·vitest 655·build·e2e smoke, 화면 1280·390(한·베). e2e flows의 '페이지 오류 없음' 1건은 바꾸기 전 코드에서도 실패할 때가 있음(이 환경에서 막힌 지도 칸)
- 남은 문제: 운영 화면 확인(대표 "광장 화면 적용" 받음)

## 2026-12-27 방·숙소에서 일자리로 넘어가면 0건이던 오류
- 요청: 일자리 화면이 비어 있음(대표 화면 사진)
- 원인: 목록 화면을 일자리·생활이 같이 써서, 앞 화면이 고른 종류(방·중고·상점)가 남아 일자리에서도 그 종류만 찾음
- 변경: 서비스마다 화면을 새로 열게 함(목록·올리기·상세·지원 화면 모두 — `listings/service.tsx`)
- 검증: 운영에서 재현, 고친 뒤 e2e 전체와 새 확인 3개(방·중고·상점 → 일자리) 통과
- 남은 문제: 없음

## 2026-12-27 귀국 준비 꿀팁·오래된 운영 점검 고침
- 요청: '베트남에 돌아가기 전에' 글(대표 "ok"), Việc gần Tôi는 은근하게
- 변경: 글 1개와 끝 한 줄 링크. 운영 점검 `delete_general_jobs`가 받기로 한 Facebook 일자리까지 세어 실패하던 것을 공공 기관 공고만 보게 고침(실제 기준은 docs/INGEST.md 그대로)
- 파일: `src/blocks/tips/*`, `public/photos/tips/going-home.webp`, `supabase/tests/delete_general_jobs_production_check.sql`
- 검증: tsc·vitest·build, 화면 확인
- 남은 문제: 병합 뒤 migrations-apply 통과 확인

## 2026-12-27 질문/답변
- 요청: 시안 승인("돌려") — 질문/답변
- 변경: `/qna` 목록·질문하기·상세(답변, 도움 됐어요, 답 고르기, 내리기, 신고), 자동 번역, 알림. DB 표 3개·함수. 꿀팁 글에 '질문하기' 단추. '준비 중' 표에서 qna 뺌
- 파일: `src/blocks/qna/*`, `platform/data/*`, `api/listing-texts.js`, `AdminPage.tsx`, `supabase/migrations/20261228000000_qna.sql`, 시험 3곳, e2e
- 검증: tsc·경계·vitest·test:db·build·e2e, 화면 1350·1000·390
- 남은 문제: 대표 Approve 뒤 운영 DB 적용·운영 화면 확인

## 2026-12-27 생활 꿀팁
- 요청: 시안 4장 승인("돌려") — 생활 꿀팁부터
- 변경: `/tips` 목록(큰 글 + 사진 카드, 주제 버튼, 쪽 번호)과 글 화면, 글 13개(한·베·영). 메인 '많이 묻는 질문' 2개를 해당 글로 연결. '준비 중' 표에서 tips 뺌
- 파일: `src/blocks/tips/*`, `registry.ts`, `pcLinks.ts`, `HomePc.tsx`, `messages.ts`, `public/photos/tips/*`, `tests/tips.test.ts`, `e2e/flows.mjs`
- 검증: tsc·경계·vitest·build·e2e, 화면 1350·1000·390
- 남은 문제: 질문/답변(DB 표 필요), 쓰레기 버리기·휴대폰 사진은 무료 사진을 못 찾음
