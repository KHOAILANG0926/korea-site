# WORK_LOG (최근 10개만, 장기 이력은 git)

## 2026-12-20 일반 일자리 삭제·고용24 외국인 채용 공고만
- 요청: 대표 "한국에 있는 베트남 사람들한테 올려야 되는데 구분 없이 올리면 어떡하냐" → "외국인 채용 표시 있는 거 빼고 다 삭제해".
- 변경: 수집 입구에서 공공 공고(고용24)는 채용 대상 조건 없음·한국 국적 필요면 제외. migration으로 조건 없는 수집 일자리 삭제(조회 322건, 남김 28건).
- 파일: api/_lib/ingest.js, supabase/migrations/20261227000000_delete_general_jobs.sql, supabase/tests/delete_general_jobs_production_check.sql, scripts/crawl/ingest*.test.ts, docs/INGEST.md
- 검증: tsc·vitest 535·build·test:db 통과.
- 남은 문제: 삭제는 되돌릴 수 없음(대표 확인). 공고가 28건으로 줄어듦.


## 2026-12-20 일자리 상세 알바몬 구성 + 상세 지도 Google
- 요청: 대표 "이 구성은 알바몬 구성이 아닌데" → "진행해". #137(12-18)은 master와 충돌해 미반영이었음.
- 변경: 상세(머리·요약 4칸·탭·근무조건·모집조건·근무지역·상세요강·연락 상자)를 #137에서 가져옴. 상세 지도는 Google 끼워 넣기(키 불필요), 길찾기는 Google 링크. 뺀 것: 자동 번역·번역 서버·직종 사진·목록·목록 지도 변경.
- 파일: src/platform/listings/ListingDetail.tsx·jobInfo.ts(+시험)·Applications.tsx·service.tsx·WageText.tsx·jobMessages.ts, src/platform/geo/geo.ts(+시험), theme.css
- 검증: tsc·vitest 529·build 통과.
- 남은 문제: Google 끼워 넣기 주소는 공식 문서 주소 아님 — 막히면 공식 Maps Embed API(무료, 브라우저 열쇠).

## 2026-12-20 — 일자리 사진: 직종별 대신 사진 자동
- 요청: 대표 — 일자리 카드에 사진이 하나도 없음(고용24 72건 사진 0건) → 직종별 공용 사진 자동으로 진행.
- 변경: `src/blocks/jobs/jobPhoto.ts`(고용24 공식 직종 이름 → 사진, 괄호 안 근무처 예시는 안 봄, 맞는 사진 없으면 null), `BlockKind.photo` + `useListingImage`(올린 사진 → 대신 사진, 목록·상세·메인 인기·오늘의 추천 한 곳). 사진 14장(Việc gần Bạn 사진 목록에서 800×500 webp, 출처 `public/photos/jobs/SOURCES.md`). 상세 사진이 메인 첫 화면용 `.hero` 모양을 받던 것을 `.ld-photo`로 분리.
- 검증: vitest 519·typecheck·boundaries·build, 운영 DB 72건 대조(45건 사진, 27건 맞는 사진 없음 — 요양·사회복지·보육·운전 등), 로컬 화면(운영 DB) 폰·PC 목록·상세·메인.
- 남은 문제: 요양보호사(12)·사회복지사(5)·보육교사(3)·운전·설치정비 등 사진 없음 — 사진 확보 필요. 상세 'Not allowed.' 안내는 운영에도 있는 기존 결함(별건).

## 2026-12-13 — 위치 기반 마무리·일자리 B03-01·02·생활 칸·오래된 PR 정리
- 요청: 대표 — 위치 운영 검증·기반 마무리 / 체크리스트 정정 / 일자리 먼저, 생활 다음 / 오래된 PR 대체 확인 후 정리.
- 변경: PR #98(`requestPosition` — 위치를 받아도 실패 안내가 뜨던 결함, 체크리스트 정정), #60·#61·#62(기존 초안에 master 합침·e2e 흐름 추가 뒤 병합), #26·#73 닫음, #99(#73 미반영분).
- 지운 것/합친 것: #73의 #72로 대체된 부분은 옮기지 않음.
- 검증: vitest·typecheck·boundaries·build, e2e/flows.mjs 실제 브라우저, 운영 화면 PC·모바일(가까운 순 318km·실패 안내 없음).
- 남은 문제: B03 나머지는 대표 결정·DB 승인 필요(그룹 #97), #99 대표 Approve.

## 2026-12-13 — 작업 큐 초안 자동 Ready(A안: 큐 코드 기록만 근거)
- 요청: 대표 — 큐 코드가 일반 작업으로 판정·기록한 작업만 자동 Ready / AI가 쓴 본문·댓글·라벨로 권한 부여 금지 / 통합·이동 때 대표 결정 대기 유지 / Ready 전환·병합 직전 재확인 / 메신저 보류 유지 / 불합격 4회 사례를 회귀 시험에.
- 변경: `scripts/work-group.mjs` `taskHold`(일반 작업 판정 한 곳)·`integratedLine`(통합 때 `(대기: 대표)` 유지)·명령 `task-hold`. `claude-task.yml` 큐 집기 단계가 판정해 `normal` 입력으로 넘김. `scripts/claude-publish.mjs` `queueRecord`(PR에 고정 형식 기록). `scripts/approval-gate.mjs` `queueTask`(기록 읽기 — 큐 봇·같은 브랜치만)·Ready 전환·병합 직전 재확인(`queueHold`).
- 지운 것/합친 것: 앞선 시도본의 본문 연결 줄 기반 판정(`draftHold`·`linkedNeedsLee`)은 쓰지 않음 — 판정은 `taskHold` 한 곳.
- 독립 검증(5차) 지적 반영: 기록 위조·보류 소실 경로는 없음으로 확인됨. 지적 3건 — 사람이 초안으로 되돌린 PR을 다시 Ready(→ PR마다 한 번만) / 표현이 다른 대표 대기(→ 줄 단위 한 규칙) / 'Draft' 문장 표현 차이(→ PR+Draft·초안이 한 줄).
- 검증: vitest 347개(게이트 실행 시험에 불합격 1~5차 사례)·typecheck·build. 실제 작동은 병합 뒤 확인(GITHUB_TOKEN의 Ready 전환 권한 포함).
- 남은 문제: 기록 없는 기존 큐 초안은 자동 전환하지 않는다(사람이 Ready).

## 2026-12-13 — 승인 프로세스 정상화 마무리(요구사항 일부 전달 강제 차단·병렬 작업 분리)
- 요청: 대표 — 대표 결정 대기는 보호하면서 일반 작업 초안 자동 Ready / 요구사항 파일 잘림·누락 시 통과를 코드로 차단 / 세 기준 운영 검증 / 광장·메신저와 작업 분리.
- 변경: `scripts/claude-publish.mjs` `enforceComplete` + `claude-task.yml` `req_complete`(요구사항 파일이 일부만 전달되면 met → unknown, 통과 아님). CLAUDE.md 8절(병렬 작업 분리·공통 파일 조율). 작업 그룹 #78.
- 넣지 않은 것: 큐 초안 자동 Ready — 보류를 게이트가 판정하는 방식으로 바꿔 다시 만들었으나 독립 검증 4번째도 불합격(needs-lee 이슈가 그룹에 통합되면 표시 소실 / 그룹 라벨 없는 이슈의 대기 항목 / 모델이 쓰는 연결 줄에 의존). 시도본은 `claude/approval-auto-ready` 브랜치에 보관.
- 지운 것/합친 것: 없음 — 기존 게시 단계 안에 판정을 넣음.
- 검증: vitest·typecheck·build. 실제 작동은 병합 뒤 확인.
- 남은 문제: 큐 초안 자동 Ready 방식은 대표 결정 필요(큐가 집은 이슈를 신뢰 코드가 직접 기록하는 방식 제안).

## 2026-12-13 — 승인 프로세스 정상화(승인 시점·반복 승인 방지·승인 이후 자동 재개)
- 요청: 대표 「승인 프로세스 정상화 및 강제 적용」 — #64→#67 재승인 사례 참고, 판정 기준·보호는 유지, 부족한 곳만 코드로.
- 변경: `scripts/approval-gate.mjs` — 초안·충돌 PR은 검증·승인 요청 없음 / 승인 요청 글에 승인 1회로 이어지는 것 / 병합 거절 한 번 재시도·상태 안내 / 병합 뒤 시작한 것을 PR에 기록. CLAUDE.md 8절.
- 넣지 않은 것: 큐 초안 PR 자동 Ready — 별도 독립 검증 3회가 대표 결정 대기(needs-lee) 작업의 Draft 보류를 푸는 길을 매번 찾아 뺐다(큐 초안을 누가 Ready로 바꿀지는 대표 결정).
- 독립 검증 보강: 검증 잡이 최초 요구사항을 파일로 전달 + 확인 번호 대조(읽지 않으면 충족 판정 불가), `requirements: unknown`은 통과 아님. 검증 잡 모델 Sonnet. 구독 토큰 사용 확인(실행 49066837031).
- 지운 것/합친 것: 없음 — 기존 게이트 안의 조건·글만 고침(처음 넣었던 수집 항목 자동 보내기는 승인 프로세스 범위가 아니라 뺌).
- 검증: vitest(게이트 단위·실행 시험 추가)·typecheck·build. 실제 작동은 병합 뒤 다음 PR에서 확인.
- 남은 문제: 승인 뒤 병합이 두 번 다 거절되면 다음 게이트 이벤트까지 기다린다(별도 예약 없음).

## 2026-12-13 — 수집 열쇠를 배포 열쇠에서 다시 만들 수 있게 (그룹 #41)
- 요청: PR #64 병합 뒤 `ingest-send` 실행(49054104569)이 실패 — Vercel 운영 변수 INGEST_TOKEN이 Sensitive라 값을 읽지 못함 [직접 확인 — 실행 로그].
- 변경: `scripts/ops/ingest-token.mjs`(배포 열쇠로 고정 글자를 서명한 값, 한 곳). `ingest-setup.yml`이 그 값으로 INGEST_TOKEN을 맞추고(있으면 값만 갱신, 삭제 없음), `ingest-send.yml`은 Vercel에서 읽지 않고 같은 값을 다시 만든다.
- 지운 것/합친 것: `ingest-send`의 Vercel 변수 조회 단계·`ingest-setup`의 무작위 생성(`openssl rand`)을 지움 — 열쇠 만드는 곳이 한 곳으로 합쳐짐.
- 검증: vitest·typecheck·build. 실제 동작은 병합 뒤 `ingest-setup` → 재배포 → `ingest-send` 순서로 확인.
- 남은 문제: 배포 열쇠(VERCEL_TOKEN)를 바꾸면 `ingest-setup` 재실행·재배포 필요.

## 2026-12-12 — 수집 항목 보내기 워크플로 + 실제 공고 1건 (그룹 #41)
- 요청: 공고 원문을 직접 확보해 /api/ingest 등록·공개 판정 검증까지 진행(대표 12-12).
- 변경: `.github/workflows/ingest-send.yml`(수동 실행, master 전용 — Vercel 운영 변수 INGEST_TOKEN 한 건만 읽어 기존 `send.mjs`로 보냄, 값 출력 없음), `send.mjs` 결과 줄에 공개·숨김 건수, 항목 파일 `scripts/crawl/items/work24-k130232612120001.json`(고용24 공개 공고, 원문 주소 없음), `docs/INGEST.md`.
- 재사용한 기존 기능: 등록 입구 `api/ingest.js`·`send.mjs`, claude-task의 'Vercel 변수 한 건만 읽기' 방식.
- 지운 것/합친 것: 없음 — 새 보내기 스크립트를 만들지 않고 기존 `send.mjs`를 그대로 씀.
- 검증: vitest(항목 파일 변환 제외 0건, 워크플로 열쇠 범위 시험)·typecheck·build. 운영 입구 무열쇠 응답 401(서버 설정 완료 확인). 실제 등록은 병합 뒤 실행.
- 남은 문제: INGEST_TOKEN이 Vercel Sensitive 변수면 워크플로가 값을 못 읽는다(실행해 봐야 확인).

## 2026-12-12 — 검증 뒤 승인 게이트 재판정 (그룹 #41)
- 요청: PR #56·#57에서 독립 검증이 통과했는데 게이트 상태가 `독립 검증 결과 없음`에 머문 결함 수정.
- 원인 [직접 확인 — 실행 기록 30건 대조]: 게이트가 GITHUB_TOKEN으로 시작한 claude-task 실행은 끝나도 workflow_run을 깨우지 않는다(봇이 시작한 실행 뒤 게이트 0번, 사람 토큰이 시작한 실행 4번은 1~2초 안에 게이트 실행).
- 변경: `claude-task.yml`에 `review-gate` 잡(검증 실행이 끝나면 결과와 상관없이 approval-gate를 workflow_dispatch로 한 번 부름, 권한 actions: write 하나, 저장소 받지 않음). 시험 `workflow-secrets.test.ts`.
- 지운 것/합친 것: 없음 — 기존 workflow_run 연결은 사람 토큰이 시작한 실행에서 동작하므로 그대로 둠.
- 독립 검증 지적 반영: 게이트를 부르는 잡이 같은 실행 안에 있어 실행 전체는 아직 진행 중으로 보임 → 결과 없이 끝난 경우 게이트가 계속 기다림. `approval-gate.mjs` `settleReviewRun`: 검증·게시 잡이 둘 다 끝났으면 끝난 실행으로 센다(시험: 단위 4·실행 2).
- 검증: vitest·typecheck·build 통과. 실제 동작은 병합 뒤 다음 승인 대상 PR에서 확인.
- 남은 문제: 없음.

## 2026-12-12 — 봇 병합 뒤 DB 적용 자동 시작 (그룹 #41)
- 요청: 첫 관리자 지정 PR #56 진행 중 발견 — 병합됐는데 migrations-apply가 시작되지 않음.
- 원인: approval-gate가 GITHUB_TOKEN으로 병합하면 push 트리거가 돌지 않는다. 배포(vercel-deploy)만 직접 부르고 DB 적용은 부르지 않았다.
- 변경: `scripts/approval-gate.mjs` — 병합 뒤 부를 워크플로를 `postMergeWorkflows` 한 곳에서 정함(배포는 항상, migrations-apply는 그 워크플로 push 경로의 파일이 바뀐 PR만). 시작 실패는 사유를 남기고 나머지를 계속.
- 지운 것/합친 것: 배포 호출 한 줄을 같은 반복문으로 합침.
- 검증: 단위 시험(경로 목록을 워크플로 paths와 대조)·실행 시험(가짜 GitHub API로 병합 → 호출 기록) 추가, vitest 288·typecheck·build 통과. PR #56은 수동 실행으로 적용 완료(48960072462).
- 남은 문제: 없음(병합 뒤 다음 migration PR에서 실제 동작 확인).

## 2026-12-12 — 첫 관리자 지정 migration (그룹 #41)
- 요청: 대표가 지정한 계정(Google 로그인) 프로필을 관리자로 올리는 PR.
- 변경: `20261216000000_first_admin.sql`(그 프로필 1개만 role=admin + admin_actions 기록 1줄, 프로필 없으면 전체 취소), 운영 확인 SQL에 '관리자 1명 이상' 추가, PGlite 시험 추가.
- 지운 것/합친 것: 새 운영 확인 파일을 만들지 않고 `member_admin_production_check.sql`·`member_admin.pglite.test.mjs`에 합침.
- 검증: typecheck·경계·vitest 283·test:db·build 통과(로컬). 운영 적용은 병합 뒤 migrations-apply.
- 남은 문제: 병합 뒤 ingest-setup(owner_id)·실제 공고 1건 등록 검증.

## 2026-12-07 기본 플랫폼 뼈대
- 요청: B01~B10 시험 앱 위에 블록 구조·공통 시스템·실제 DB 연결 구조 완성.
- 변경: platform/blocks 분리, Repo 추상화(Local/Supabase), 핵심 스키마·RLS 마이그레이션, 경계 검사, e2e flows, migrations-apply·배포 env 연결.
- 검증: typecheck·경계·vitest 21·test:db·build·e2e 11+13 통과(시험 모드). 실제 Supabase·배포·다기기는 미확인.
- 남은 문제: 전용 Supabase 프로젝트·Secrets·Google OAuth 대표 조치 필요.
