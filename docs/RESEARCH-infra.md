# 인프라 조사: 무료 등급·통화·번역 (2026-12-05)

출처는 웹 검색 결과(2차 자료 포함)이며 **공식 가격 페이지를 직접 열어 확인한 것이 아니다**. 숫자는 결정 전에 공식 페이지로 다시 확인한다 [추정 포함].

## 1. Supabase 무료 등급 (전용 프로젝트용)
- 무료: 활성 프로젝트 2개(일시정지된 것은 제외라는 자료 있음), DB 500MB, 파일 1GB, 이동량 5GB, 월 활성 사용자 5만(옛 자료는 1만으로 상충). 1주 비활동 시 자동 일시정지. 유료 Pro 월 $25(첫 프로젝트 포함, 추가 프로젝트 월 약 $10).
- 판단: 개발·시험 단계는 무료로 가능. 실서비스(항상 켜짐·백업)는 유료 전환 가능성이 높다. JOBI가 유료 조직이면 같은 조직에 만들 때 프로젝트가 추가 과금될 수 있으므로 **별도 조직(무료)에 새로 만드는 것을 권고**한다(청구도 분리).
- 출처: [Supabase pricing](https://supabase.com/pricing), [2026 한도 정리](https://dev.to/mahdi_benrhouma_fe1c6005/supabase-free-tier-limits-in-2026-what-you-actually-get-and-when-you-will-hit-them-4mhe), [비용 가이드](https://www.cloudzero.com/blog/supabase-pricing/)

## 2. 음성·영상 통화 비교
| 방식 | 비용 | 구현 난이도 | 맞는 곳 |
|---|---|---|---|
| WebRTC 직접 연결(P2P)+STUN | 무료 | 낮음 — **이미 구현·로컬 검증함**(두 탭 연결 성공 [직접 확인]) | 1:1 통화 |
| 위 + TURN(방화벽 뒤 연결용), Cloudflare Realtime TURN | 월 1TB 무료 후 GB당 $0.05(SFU와 공유 한도, 문구 상충 [미확인]) | 낮음(열쇠 등록만) | 1:1 실서비스 |
| LiveKit Cloud(Build 무료) | 무료 월 5,000 분·동시 100명(2차 자료, 대역폭 한도 미확인) | 중간(서버 토큰 함수 필요) | 3명 이상 그룹 통화 |
| Jitsi: JaaS(8x8) | 무료 월 25명 → 월 $99(300명) 등 | 낮음(iframe) | 공개 meet.jit.si는 시험용이라는 2차 자료 [미확인] |
| 직접 서버(LiveKit·Jitsi 자체 호스팅) | 서버비 | 높음 | 지금은 부적합 |
- 판단(대표 확인 대상): **1:1 통화 = P2P + Cloudflare TURN**(비용 거의 0, 구현됨). **그룹 통화 = LiveKit 무료 등급**(필요해질 때). 그룹 소규모(≤4)는 P2P 다자 연결도 가능하나 품질이 떨어진다.
- 출처: [Cloudflare TURN 가격](https://developers.cloudflare.com/realtime/pricing/), [LiveKit 한도](https://docs.livekit.io/deploy/admin/quotas-and-limits/), [LiveKit 요금](https://livekit.com/pricing), [JaaS 요금](https://cpaas.8x8.com/en/pricing/jitsi-as-a-service-pricing/)

## 3. 번역
- **화면 글자(UI)**: 한국어·베트남어·영어 구현 완료(`src/i18n`), 국가와 언어는 따로 선택. 언어 추가는 messages.ts에 칸만 추가.
- **사용자가 쓴 글 자동 번역**: 제공자 미정(`src/core/translate.ts`에 자리만). 후보: Google Cloud Translation(월 50만 자 무료, LLM 번역은 처음부터 과금), Microsoft(월 200만 자 무료라는 자료 [미확인]), MyMemory(일 1,000건 [미확인]), LibreTranslate 자체 호스팅(서버비). 비용을 줄이려면 서버 함수에서 번역 결과를 DB에 저장해 같은 글은 한 번만 번역한다. 키 등록이 필요해 DB·서버 연결 뒤 진행.
- 출처: [Google Translation 요금](https://cloud.google.com/translate/pricing), [무료 번역 API 비교](https://unanswered.io/guide/best-free-translation-apis)

## 4. 대표 조치 목록(이 조사에서 나온 것만)
1. Supabase: 새 무료 조직 → 새 프로젝트 만들기(단계는 CHECKLIST 하단). 
2. (통화 실서비스 때) Cloudflare 계정에서 TURN 키 발급.
3. (번역 때) 번역 제공자 선택과 키 발급.
