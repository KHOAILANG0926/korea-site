// 핵심 흐름 점검(시험 모드·같은 브라우저 두 탭=두 회원): node e2e/flows.mjs (먼저 npm run build)
// 등록→내 정보 관리 / 검색→서비스→상세 / 상세→1:1 대화 / 알림→이동 / 관심→목록→상세
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const srv = spawn('npx', ['vite', 'preview', '--port', '4174', '--strictPort'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 2500))
const base = 'http://localhost:4174'; const results = []
const ok = (n, c) => { results.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n) }
const seen = (p, id, ms = 5000) => p.getByTestId(id).first().waitFor({ timeout: ms }).then(() => true, () => false)
const browser = await chromium.launch()
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'ko-KR' })
  const A = await ctx.newPage(); const B = await ctx.newPage(); const errors = []
  for (const p of [A, B]) p.on('pageerror', (e) => errors.push(e.message))
  for (const [p, n] of [[A, 'Owner'], [B, 'Seeker']]) { await p.goto(base + '/auth'); await p.getByTestId('nick').fill(n); await p.getByTestId('signup').click(); await seen(p, 'home-search') }
  // 이미지: 잘못된 파일은 안내하고, 이미지는 미리보기 후 등록된다
  await A.goto(base + '/jobs/new')
  await A.getByTestId('post-image').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
  ok('이미지 아닌 파일 거절 안내', (await A.locator('p.muted').innerText().catch(() => '')).length > 0)
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  await A.getByTestId('post-image').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png })
  ok('이미지 미리보기', await seen(A, 'post-image-preview'))
  // 등록 → 내 정보
  await A.goto(base + '/post'); await A.locator('a.svc[href="/jobs/new"]').click()
  await A.getByTestId('post-title').fill('Kho hàng Incheon'); await A.getByTestId('post-desc').fill('창고 포장'); await A.getByTestId('post-address').fill('12 Nguyễn Huệ, Hà Nội'); await A.getByTestId('post-attr-visa').fill('E-9'); await A.getByTestId('post-submit').click()
  ok('등록 뒤 상세에 주소 표시', await seen(A, 'detail-address'))
  ok('일자리 칸(비자)이 상세에 표시', (await A.getByTestId('detail-attr').allInnerTexts().catch(() => [])).some((x) => x.includes('E-9')))
  await A.goto(base + '/me'); ok('등록 공고가 내 정보에 표시', await seen(A, 'my-listing'))
  // 생활 등록: 종류마다 그 종류의 칸만 나온다(방 → 보증금, 중고 → 물건 상태)
  await A.goto(base + '/living/new'); await A.getByTestId('post-kind').selectOption('room')
  const roomOk = await seen(A, 'post-attr-deposit'); await A.getByTestId('post-kind').selectOption('used')
  ok('생활 종류별 칸(방 보증금 / 중고 물건 상태)', roomOk && await seen(A, 'post-attr-condition') && (await A.getByTestId('post-attr-deposit').count()) === 0)
  // 검색: 성조 없이 입력해도 찾고, 없는 낱말은 못 찾는다(화면 → 목록 연결)
  await B.goto(base + '/jobs'); await B.getByTestId('listing-search').fill('kho hang'); ok("성조 없는 검색 'kho hang'으로 찾음", await seen(B, 'listing'))
  await B.getByTestId('listing-search').fill('kho seoul'); await B.waitForTimeout(300); ok('없는 낱말 조합은 못 찾음', (await B.getByTestId('listing').count()) === 0)
  // 일자리 칸으로 거르기: 등록된 값(E-9)이 선택지에 나오고, 고르면 그 공고만 남는다
  await B.getByTestId('listing-search').fill(''); await B.getByTestId('filter-visa').selectOption('E-9'); await B.waitForTimeout(300)
  ok('비자 칸으로 거르기', (await B.getByTestId('listing').count()) === 1 && (await B.getByTestId('listing').first().innerText()).includes('Kho hàng'))
  await B.getByTestId('filter-visa').selectOption(''); await B.waitForTimeout(200)
  // 메인: 실제 등록 공고가 '인기 일자리'에 보이고, 메뉴·광장 진입·하단 메뉴가 동작
  await B.goto(base + '/'); ok('메인 인기 일자리에 실제 공고', await seen(B, 'home-job'))
  await B.getByTestId('menu-room').click(); ok('방/숙소 바로가기 → 생활(방)', B.url().includes('/living?kind=room'))
  await B.goto(base + '/'); await B.getByTestId('svc-plaza').click({ position: { x: 150, y: 400 } }).catch(() => {}); await B.waitForTimeout(300)
  ok('미니어처 클릭 → 광장 진입', B.url().endsWith('/plaza'))
  await B.getByTestId('tab-me').click(); ok('하단 내 정보', B.url().endsWith('/me'))
  // 검색 → 서비스 → 상세
  await B.goto(base + '/'); await B.getByTestId('home-search').fill('Incheon'); await B.getByTestId('home-search').press('Enter')
  ok('통합 검색에 결과', await seen(B, 'search-hit')); await B.getByTestId('search-hit').first().click()
  ok('결과 → 상세', await seen(B, 'listing-detail'))
  // 간편 지원 → 채용 관리(작성자 확인·합격) → 지원 현황(지원자)에 결과, 게시 마감 표시
  const detailUrl = B.url(); ok('마감일 없이 등록한 공고는 마감일 미기재(상시로 바꾸지 않음)', (await B.getByTestId('detail-expiry-text').innerText().catch(() => '')).includes('미기재'))
  await B.getByTestId('apply-open').click(); await B.getByTestId('apply-message').fill('Visa D-10, 2 năm kinh nghiệm'); await B.getByTestId('apply-send').click()
  ok('간편 지원 → 상태 표시', (await B.getByTestId('app-status').first().innerText().catch(() => '')).length > 0)
  await A.goto(base + '/jobs/hiring'); ok('채용 관리에 지원자', await seen(A, 'applicant'))
  ok('지원 메시지가 작성자에게 보임', (await A.getByTestId('applicant').first().innerText()).includes('D-10'))
  await A.getByTestId('applicant-accept').first().click(); await A.waitForTimeout(300)
  await B.goto(base + '/jobs/applied'); ok('지원 현황에 합격 표시', await seen(B, 'applied') && (await B.getByTestId('app-status').first().innerText()).includes('합격'))
  // 업체가 채용을 마감하면 남에게 안 보이고, 다시 상시 채용으로 바꾸면 보인다(기본 기간·상한 없음)
  await A.goto(base + '/jobs/hiring'); await A.getByTestId('expiry-close').first().click(); await A.waitForTimeout(300)
  await B.goto(base + '/jobs'); await seen(B, 'listing-count'); ok('채용 마감한 공고는 남의 목록에 안 보임', !(await B.locator('.jb-list').innerText().catch(() => '')).includes('Kho hàng Incheon'))
  await A.goto(base + '/jobs/hiring'); await A.getByTestId('expiry-open').first().click(); await A.waitForTimeout(300)
  ok('업체가 상시 채용으로 정하면 상시 표시', (await A.getByTestId('hiring-expiry-text').first().innerText().catch(() => '')).includes('상시'))
  await B.goto(base + '/jobs'); await seen(B, 'listing-count'); ok('상시 채용으로 바꾸면 다시 보임', (await B.locator('.jb-list').innerText().catch(() => '')).includes('Kho hàng Incheon'))
  await B.goto(detailUrl); await seen(B, 'listing-detail')
  // 관심 → 관심 목록 → 상세
  await B.getByTestId('detail-fav').click(); await B.goto(base + '/favorites')
  ok('관심 목록에 표시', await seen(B, 'favorite')); await B.getByTestId('favorite').first().getByRole('link').click(); ok('관심 → 상세', await seen(B, 'listing-detail'))
  // 상세 → 1:1 대화
  await B.getByTestId('detail-chat').click(); await seen(B, 'chat-input'); await B.getByTestId('chat-input').fill('지원합니다'); await B.getByTestId('chat-send').click()
  ok('상세에서 시작한 1:1 메시지', await seen(B, 'msg'))
  // 알림 → 대화로 이동
  await A.goto(base + '/notices'); ok('상대에게 알림 도착', await seen(A, 'notice')); await A.getByTestId('notice').first().getByRole('link').click()
  ok('알림 → 대화 화면', await seen(A, 'msg')); ok('상대 메시지 내용', (await A.getByTestId('msg').first().innerText()).includes('지원합니다'))
  // 광장 → 친구 → 대화
  await A.goto(base + '/plaza'); await A.getByTestId('char-name').fill('오너'); await A.getByTestId('char-save').click()
  await B.goto(base + '/plaza'); await B.getByTestId('char-name').fill('시커'); await B.getByTestId('char-save').click()
  await B.goto(base + '/plaza/people'); await B.getByTestId('find-name').fill('오너'); await seen(B, 'person'); await seen(B, 'friend-add', 15000); await B.getByTestId('friend-add').click()
  await A.goto(base + '/me'); ok('친구 요청이 내 정보에 표시', await seen(A, 'friend-accept')); await A.getByTestId('friend-accept').click()
  await A.waitForTimeout(300); await B.goto(base + '/me'); await B.waitForTimeout(500); ok('수락 후 양쪽 친구', (await B.getByTestId('friend').first().innerText()).includes('✓'))
  // 차단
  await B.goto(base + '/chat'); await B.getByTestId('thread').first().getByRole('link').click(); await seen(B, 'block'); await B.getByTestId('block').click()
  await B.waitForURL('**/chat'); ok('차단 후 대화 목록으로', true)
  // 오류 격리: 한 서비스(일자리) 화면을 못 불러와도 상단·하단 메뉴와 다른 서비스는 계속 쓸 수 있다
  const C = await ctx.newPage(); await C.goto(base + '/auth'); await C.getByTestId('nick').fill('Iso'); await C.getByTestId('signup').click(); await seen(C, 'home-search')
  await C.route('**/assets/*.js', (r) => r.abort())
  await C.getByTestId('menu-jobs').click()
  ok('서비스 오류는 그 영역에만 표시', await seen(C, 'service-error') && await C.getByTestId('tab-me').isVisible())
  await C.unroute('**/assets/*.js'); await C.getByRole('button', { name: /다시 시도|Retry/ }).click()
  ok('오류 화면의 다시 시도로 서비스가 복구됨', await seen(C, 'listing-new', 8000))
  await C.getByTestId('tab-home').click()
  ok('다른 서비스로 이동하면 오류가 풀림', await seen(C, 'home-search') && (await C.getByTestId('service-error').count()) === 0)
  // 잡히지 않은 약속 실패도 앱을 멈추지 않고 알림으로 보인다
  await C.evaluate(() => { void Promise.reject(new Error('시험용 실패')) })
  ok('잡히지 않은 실패는 알림으로', await seen(C, 'toast') && await C.getByTestId('tab-me').isVisible())
  // 권한: 일반 회원은 관리자 화면 거절, 관리자 권한 회원은 등록물을 숨기고 되살릴 수 있다
  await A.goto(base + '/admin'); ok('일반 회원은 관리자 화면 거절', await seen(A, 'admin-denied'))
  await C.evaluate(() => { const st = JSON.parse(localStorage.getItem('gh_local_state_v1')); st.members.find((m) => m.nickname === 'Iso').role = 'admin'; localStorage.setItem('gh_local_state_v1', JSON.stringify(st)) })
  await C.goto(base + '/admin'); ok('관리자 화면에 회원·등록물', await seen(C, 'admin-page') && (await C.getByTestId('admin-listings').locator('li').count()) >= 1)
  await C.getByTestId('admin-toggle').first().click(); await C.waitForTimeout(300)
  ok('관리자가 등록물을 숨김', (await C.getByTestId('admin-listings').locator('li').first().innerText()).includes('(') )
  // 정지: 관리자가 회원을 정지하면 그 회원은 글을 올릴 수 없고 안내 배너가 보인다
  await C.getByTestId('admin-member').filter({ hasText: 'Owner' }).getByTestId('admin-suspend').click(); await C.waitForTimeout(300)
  await A.goto(base + '/jobs/new'); ok('정지 회원에게 안내 배너', await seen(A, 'suspended-banner'))
  await A.getByTestId('post-title').fill('정지 중 등록'); await A.getByTestId('post-submit').click()
  ok('정지 회원의 등록은 거절 안내', await seen(A, 'toast') || (await A.locator('p.muted').allInnerTexts()).some((x) => x.includes('정지')))
  await ctx.setOffline(true); ok('오프라인 안내', await seen(C, 'offline')); await ctx.setOffline(false); await C.waitForTimeout(300)
  ok('온라인 복귀 시 안내 사라짐', (await C.getByTestId('offline').count()) === 0)
  ok('페이지 오류 없음', errors.length === 0); if (errors.length) console.log(errors)
} finally { await browser.close(); srv.kill() }
process.exit(results.every(Boolean) ? 0 : 1)
