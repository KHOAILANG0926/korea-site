# Zalo 로그인 연결 (JOBI의 Zalo 앱·중계 재사용)

결정(대표 2026-12-10): 이미 동작하는 JOBI의 Zalo 앱과 베트남 IP 중계를 그대로 쓴다. 새 서버·새 중계·새 앱을 만들지 않는다.
- 공유하는 것: Zalo 앱(App ID/Secret), 중계(`ZALO_RELAY_URL`/`KEY`; 중계는 상태 없이 사용자 조회만 전달).
- 따로인 것: 계정·DB·Supabase(KOREA 독립), `/api/zalo-token` 함수는 KOREA 저장소 코드(KOREA 서비스키로 KOREA 계정만 생성).
- JOBI 서버·서비스·설정은 건드리지 않는다. 나중에 분리하려면 KOREA 전용 Zalo 앱·중계로 값만 바꾸면 된다(코드 수정 없음).
- 감수할 점: 중계 키가 KOREA Vercel에도 저장됨, 중계 장애는 양쪽에 영향.

## 대표님 설정 (코드·배포는 완료)
1. Zalo 개발자 사이트(https://developers.zalo.me/)에서 JOBI가 쓰는 앱의 Callback URL에 `https://korea-site-psi.vercel.app/zalo-callback` 추가(기존 URL은 유지).
2. Vercel korea-site 프로젝트(Settings → Environment Variables, Production·Preview)에 5개 입력:
   - JOBI Vercel에서 값 복사: `VITE_ZALO_APP_ID`, `ZALO_APP_SECRET`, `ZALO_RELAY_URL`, `ZALO_RELAY_KEY`
   - KOREA Supabase(Project Settings → API Keys)의 `SUPABASE_SERVICE_ROLE_KEY` (서버 전용, `VITE_` 금지)
3. 입력 뒤 재배포(또는 아무 커밋 반영)하면 활성화. 이후 로그인 시험은 개발자가 한다.
