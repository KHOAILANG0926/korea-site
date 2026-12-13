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
  await A.getByTestId('post-title').fill('Kho hàng Incheon'); await A.getByTestId('post-desc').fill('창고 포장'); await A.getByTestId('post-address').fill('12 Nguyễn Huệ, Hà Nội'); await A.getByTestId('post-attr-visa').fill('E-9'); await A.getByTestId('post-attr-wage').fill('10030'); await A.getByTestId('post-attr-wageUnit').selectOption('hour'); await A.getByTestId('post-submit').click()
  ok('등록 뒤 상세에 주소 표시', await seen(A, 'detail-address'))
  const jobUrl = A.url()
  ok('급여는 원래 급여로 표시(환율 없으면 환산 없음)', (await A.getByTestId('detail-wage').innerText().catch(() => '')).includes('10,030') && (await A.getByTestId('wage-vnd').count()) === 0)
  await A.getByTestId('detail-translate').click(); ok('시험 모드 번역 단추는 안내만', (await A.getByTestId('detail-msg').innerText().catch(() => '')).length > 0)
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
  // 관심 → 관심 목록 → 상세
  await B.getByTestId('detail-fav').click(); await B.goto(base + '/favorites')
  ok('관심 목록에 표시', await seen(B, 'favorite')); await B.getByTestId('favorite').first().getByRole('link').click(); ok('관심 → 상세', await seen(B, 'listing-detail'))
  // 상세 → 1:1 대화
  await B.getByTestId('detail-chat').click(); await seen(B, 'chat-input'); await B.getByTestId('chat-input').fill('지원합니다'); await B.getByTestId('chat-send').click()
  ok('상세에서 시작한 1:1 메시지', await seen(B, 'msg'))
  // 알림 → 대화로 이동
  await A.goto(base + '/notices'); ok('상대에게 알림 도착', await seen(A, 'notice')); await A.getByTestId('notice').first().getByRole('link').click()
  ok('알림 → 대화 화면', await seen(A, 'msg')); ok('상대 메시지 내용', (await A.getByTestId('msg').first().innerText()).includes('지원합니다'))
  await B.reload(); ok('상대가 읽으면 내 글에 읽음 표시', await seen(B, 'msg-read'))
  // 답장·수정·삭제·일정 제안·첨부 (B07)
  await A.getByTestId('msg').first().hover(); await A.getByTestId('msg-reply').first().click(); await A.getByTestId('chat-input').fill('답장입니다'); await A.getByTestId('chat-send').click()
  ok('답장은 원글을 인용해 표시', await seen(A, 'msg-quote', 12000))
  await A.getByTestId('msg').last().hover(); await A.getByTestId('msg-edit').last().click(); await A.getByTestId('edit-input').fill('답장 수정함'); await A.getByTestId('edit-save').click()
  ok('내 글 수정(수정됨 표시)', await A.getByText('답장 수정함').first().waitFor({ timeout: 5000 }).then(() => true, () => false) && await A.getByText(/수정됨|edited|đã sửa/).first().waitFor({ timeout: 5000 }).then(() => true, () => false))
  // 번역: 언어를 바꾸거나 원문이 수정되면 이전 번역을 버린다(시험 모드 번역기 = '[언어] 본문')
  await A.getByTestId('chat-input').fill('번역 시험 글'); await A.getByTestId('chat-send').click(); await A.getByText('번역 시험 글').first().waitFor({ timeout: 8000 })
  await B.getByTestId('lang-select').first().selectOption('vi'); const tm = () => B.getByTestId('msg').filter({ hasText: '번역 시험 글' }).last()
  await tm().waitFor({ timeout: 12000 }); await tm().getByTestId('msg-translate').click()
  ok('번역 결과 표시', await B.getByText('[vi] 번역 시험 글').first().waitFor({ timeout: 8000 }).then(() => true, () => false))
  await B.getByTestId('lang-select').first().selectOption('en'); await B.waitForTimeout(500)
  ok('내 언어를 바꾸면 이전 언어 번역이 사라짐', (await B.getByText('[vi] 번역 시험 글').count()) === 0)
  await tm().getByTestId('msg-translate').click(); await B.getByText('[en] 번역 시험 글').first().waitFor({ timeout: 8000 }).catch(() => {})
  await A.getByTestId('msg').last().hover(); await A.getByTestId('msg-edit').last().click(); await A.getByTestId('edit-input').fill('번역 시험 글 고침'); await A.getByTestId('edit-save').click()
  ok('원문이 수정되면 이전 번역 대신 새 원문', await B.getByText('번역 시험 글 고침').first().waitFor({ timeout: 12000 }).then(() => true, () => false) && (await B.getByText('[en] 번역 시험 글').count()) === 0)
  await B.getByTestId('lang-select').first().selectOption('ko')
  A.once('dialog', (d) => d.accept()); await A.getByTestId('msg').last().hover(); await A.getByTestId('msg-delete').last().click()
  ok('내 글 삭제는 자리만 남김', await seen(A, 'msg-deleted'))
  await A.getByTestId('chat-apt').click(); await A.getByTestId('apt-at').fill('2026-12-20T14:00'); await A.getByTestId('apt-place').fill('정문'); await A.getByTestId('apt-send').click()
  ok('일정 제안 카드', await seen(A, 'msg-appointment', 12000))
  await B.reload(); ok('상대에게 수락·거절 단추', await seen(B, 'apt-accept', 12000)); await B.getByTestId('apt-accept').click(); ok('수락하면 상태 표시', await seen(B, 'apt-state', 12000))
  await A.getByTestId('chat-file').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png }); ok('사진 보내기', await seen(A, 'msg-image'))
  // 광장 → 친구 → 대화
  await A.goto(base + '/plaza'); await A.getByTestId('char-name').fill('오너'); await A.getByTestId('char-save').click()
  await B.goto(base + '/plaza'); await B.getByTestId('char-name').fill('시커'); await B.getByTestId('char-save').click()
  await B.goto(base + '/plaza/people'); await B.getByTestId('find-name').fill('오너'); await seen(B, 'person'); await seen(B, 'friend-add', 15000); await B.getByTestId('friend-add').click()
  await A.goto(base + '/me'); ok('친구 요청이 내 정보에 표시', await seen(A, 'friend-accept')); await A.getByTestId('friend-accept').click()
  await A.waitForTimeout(300); await B.goto(base + '/me'); await B.waitForTimeout(500); ok('수락 후 양쪽 친구', (await B.getByTestId('friend').first().innerText()).includes('✓'))
  // 그룹 대화방: 방장 표시 → 친구 초대 → 방장이 내보내기
  await A.goto(base + '/plaza'); await A.getByTestId('room-name').fill('E2E 모임'); await A.getByTestId('room-create').click(); await A.waitForURL('**/chat/**')
  ok('그룹 방장 표시', await seen(A, 'room-owner'))
  await seen(A, 'invite-pick', 8000); await A.getByTestId('invite-pick').selectOption({ label: 'Seeker' }); await A.getByTestId('invite-send').click()
  ok('친구 초대 → 참여자 2명', await A.getByTestId('room-member').nth(1).waitFor({ timeout: 8000 }).then(() => true, () => false))
  A.once('dialog', (d) => void d.accept()); await A.getByTestId('member-kick').first().click()
  ok('방장이 내보내면 참여자 1명', await A.waitForFunction(() => document.querySelectorAll('[data-testid=room-member]').length === 1, null, { timeout: 8000 }).then(() => true, () => false))
  // 전달: 그룹방 글을 1:1 대화로
  await A.getByTestId('chat-input').fill('전달할 글'); await A.getByTestId('chat-send').click(); await seen(A, 'msg-forward', 12000)
  await A.getByTestId('msg').last().hover(); await A.getByTestId('msg-forward').last().click(); await A.getByTestId('forward-pick').selectOption({ label: 'Seeker' }); await A.getByTestId('forward-send').click()
  ok('글 전달 완료 안내', await seen(A, 'chat-note', 12000))
  await B.goto(base + '/chat'); await B.getByTestId('thread').first().getByRole('link').click()
  ok('전달된 글이 받는 대화방에 보임', await B.getByText('전달할 글').first().waitFor({ timeout: 12000 }).then(() => true, () => false))
  ok('1:1 대화 상대 접속 상태 표시', await seen(B, 'presence', 8000))
  // 연결 복구: 끊김 → 재연결·화면 복귀 신호 뒤에도 대화를 다시 불러와 같은 메시지를 보인다
  { const before = await B.getByTestId('msg').count(); await B.evaluate(() => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); document.dispatchEvent(new Event('visibilitychange')) })
    ok('재연결 뒤 대화 다시 불러옴(메시지 유지)', await B.waitForFunction((n) => document.querySelectorAll('[data-testid=msg]').length >= n && !!document.querySelector('[data-testid=chat-input]'), before, { timeout: 8000 }).then(() => true, () => false)) }
  // 차단
  await B.goto(base + '/chat'); await B.getByTestId('thread').first().getByRole('link').click(); await seen(B, 'block'); const blockedUrl = B.url(); await B.getByTestId('block').click()
  await B.waitForURL('**/chat'); ok('차단 후 대화 목록으로', true)
  // 전송 실패 복구: 보내기가 거절되면(차단됨) 쓴 글이 입력칸에 남고 안내가 보인다
  await A.goto(blockedUrl); await seen(A, 'chat-input')
  await A.getByTestId('chat-input').fill('차단 뒤 보내기'); await A.getByTestId('chat-send').click()
  ok('전송 실패 안내', await seen(A, 'chat-note', 8000)); ok('실패한 글이 입력칸에 남음', (await A.getByTestId('chat-input').inputValue()) === '차단 뒤 보내기')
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
  // 환율: 서버가 하루 한 번 저장한 값(여기서는 저장된 상태로 준비)이 있으면 급여 옆에 동 환산이 함께 보인다. 관리 화면은 읽기만.
  ok('관리 화면에 환율 직접 입력 없음', (await C.getByTestId('admin-rate-cur').count()) === 0 && await seen(C, 'admin-rate-auto'))
  await C.evaluate(() => { const st = JSON.parse(localStorage.getItem('gh_local_state_v1')); st.rates = [{ currency: 'KRW', vndPerUnit: 18.5, source: 'ExchangeRate-API', updatedAt: Date.now() }]; localStorage.setItem('gh_local_state_v1', JSON.stringify(st)) })
  await C.goto(jobUrl); ok('급여 원래 금액 + 동 환산 함께', (await C.getByTestId('wage-original').innerText().catch(() => '')).includes('10,030') && (await C.getByTestId('wage-vnd').innerText().catch(() => '')).includes('186,000'))
  ok('환율 출처 표시', (await C.getByTestId('wage-rate-src').getAttribute('href').catch(() => '')) === 'https://www.exchangerate-api.com')
  await C.goto(base + '/admin')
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
