# WORK_LOG (최근 10개만, 장기 이력은 git)

## 2026-12-13 — 승인 프로세스 정상화 마무리(큐 초안 자동 Ready·요구사항 일부 전달 강제 차단·병렬 작업 분리)
- 요청: 대표 — 대표 결정 대기는 보호하면서 일반 작업 초안 자동 Ready / 요구사항 파일 잘림·누락 시 통과를 코드로 차단 / 세 기준 운영 검증 / 광장·메신저와 작업 분리.
- 변경: `scripts/approval-gate.mjs` — `draftHold`(큐 초안 Ready 보류 판정: 연결 이슈 없음·조회 실패·needs-lee·그룹의 대기: 대표 항목·'모든 PR은 Draft'), 연결 이슈 `needs-lee`는 Ready여도 승인 대상(`linkedNeedsLee`), 보류 없으면 Ready 전환 뒤 같은 실행에서 다시 판정. `scripts/claude-publish.mjs` `enforceComplete` + `claude-task.yml` `req_complete`(일부 전달이면 met → unknown). CLAUDE.md 8절(병렬 분리 포함).
- 방법 변경: 지난 3회는 초안 상태를 보류 장치로 둔 채 예외를 붙였다 — 이번에는 보류를 게이트 판정으로 옮기고 판정 때마다 현재 상태를 조회한다.
- 지운 것/합친 것: 없음 — 기존 게이트·게시 단계 안에 판정을 넣음(새 워크플로·검사 없음).
- 검증: vitest 336개·typecheck·build. 메신저 그룹 #65에 연결된 큐 초안 #68·#77은 그룹 본문의 '모든 PR은 Draft'·대기: 대표 항목으로 보류됨(시험에 같은 모양).
- 남은 문제: 실제 운영 작동은 병합 뒤 확인. 연결 이슈 없이 만든 큐 초안은 자동 전환하지 않는다.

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

## 2026-12-05 — 1차 앱 구현(DB 없이)
- 요청: 전용 DB 방향·디자인 원본 없이 진행·통화 조사·번역 처음부터·DB 없는 작업 계속.
- 변경: 앱 `src/`(core 저장소 어댑터, i18n ko/vi/en+국가 분리, 광장·대화·친구·차단·신고·1:1 WebRTC 통화, 일자리·생활 등록, 내 정보, 관심, 알림, 검색), 시험 15개, e2e/smoke.mjs, ci.yml, vercel-deploy.yml, docs/RESEARCH-infra.md, CHECKLIST 개편.
- 지운 것/합친 것: 일자리·생활 목록·등록은 Listings 한 곳으로 합침. 골격 코드는 가져오지 않음.
- 검증: typecheck·test(15)·build·e2e(11/11) 직접 실행. CI·배포는 미확인.
- 남은 문제: 전용 Supabase(대표 조치), 번역 제공자, TURN, 디자인 원본.

## 2026-12-05 — 1차 구현 지시: 설계 3~5단계
- 요청: B01~B10 1차 구현 기준 확정, 재사용 구분·연결 구조·블록·데이터 구조 정리 후 구현.
- 변경: docs/BLUEPRINT.md 신설, CHECKLIST 구현 상태 칸으로 개편, PLAN 0절, 0001 친구 문구 후속 반영.
- 지운 것/합친 것: 없음 — 논의 내용 삭제·축소 없음.
- 검증: 문서만. jobi-app 재사용 목록은 읽기 전용 점검.
- 남은 문제: 전용 DB 결정, 디자인 원본 → 구현 시작 불가.
