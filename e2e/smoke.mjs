// 실제 브라우저 점검: node e2e/smoke.mjs (먼저 npm run build, 이 스크립트가 preview 서버를 띄운다). playwright는 환경에 설치된 것을 쓴다.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SHOTS_DIR
const srv = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { stdio: 'ignore' })
await new Promise((r) => setTimeout(r, 2500))
const base = 'http://localhost:4173'
const results = []
const ok = (name, cond) => { results.push([name, !!cond]); console.log((cond ? 'PASS ' : 'FAIL ') + name) }
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, permissions: ['camera', 'microphone'], locale: 'ko-KR' })
  await ctx.addInitScript(() => { if (!localStorage.getItem('gh_settings_v1')) localStorage.setItem('gh_settings_v1', JSON.stringify({ language: 'ko', country: 'KR' })) }) // 시험은 한국어 화면으로(처음 화면은 베트남어)
  const A = await ctx.newPage(); const B = await ctx.newPage()
  const errors = []; for (const p of [A, B]) p.on('pageerror', (e) => errors.push(e.message))
  // 가입: A=Anh, B=Bora (같은 브라우저 저장소 = 이 기기의 회원 2명)
  await A.goto(base + '/auth'); await A.getByTestId('nick').fill('Anh'); await A.getByTestId('signup').click()
  ok('가입 후 홈', await A.getByTestId('home-search').waitFor({ timeout: 5000 }).then(() => true, () => false))
  ok('시험 모드 안내 표시', await A.getByTestId('local-banner').isVisible())
  await A.getByTestId('lang-select').selectOption('vi'); ok('언어 vi 전환', (await A.locator('.tabs').innerText()).includes('Trang chủ'))
  await A.goto(base + '/me'); await A.locator('.card select', { has: A.locator('option[value=VN]') }).first().selectOption('VN'); ok('국가는 언어와 따로(내 정보에서 고른다)', (await A.getByTestId('lang-select').inputValue()) === 'vi')
  await A.getByTestId('lang-select').selectOption('ko')
  // A 캐릭터
  await A.goto(base + '/plaza'); await A.getByTestId('char-name').fill('안'); await A.getByTestId('char-save').click()
  ok('캐릭터 저장 후 무대', await A.getByTestId('stage').waitFor({ timeout: 5000 }).then(() => true, () => false))
  // B 가입은 별도 저장 세션 전환: 같은 저장소라 B 페이지에서 가입하면 현재 회원이 B로 바뀐다 → 탭별 현재 회원은 저장소 공유이므로 순서대로 처리
  await B.goto(base + '/auth'); await B.getByTestId('nick').fill('Bora'); await B.getByTestId('signup').click()
  await B.goto(base + '/plaza'); await B.getByTestId('char-name').fill('보라'); await B.getByTestId('char-save').click()
  await B.getByTestId('room-name').fill('수다방'); await B.getByTestId('room-create').click()
  await B.getByTestId('chat-input').fill('안녕하세요'); await B.getByTestId('chat-send').click()
  await B.getByTestId('msg').first().waitFor({ timeout: 5000 }).catch(() => {})
  ok('방에서 메시지 전송', (await B.getByTestId('msg').count()) === 1)
  // 사람 찾기 → 1:1
  await B.goto(base + '/plaza/people'); await B.getByTestId('find-name').fill('안'); await B.getByTestId('person').first().waitFor({ timeout: 5000 }).catch(() => {})
  ok('사람 찾기 결과', (await B.getByTestId('person').count()) === 1)
  await B.getByTestId('friend-add').click(); await B.getByTestId('person-chat').click(); await B.getByTestId('chat-input').fill('hi'); await B.getByTestId('chat-send').click()
  await B.getByTestId('msg').first().waitFor({ timeout: 5000 }).catch(() => {})
  ok('1:1 메시지', (await B.getByTestId('msg').count()) === 1)
  const dmUrl = B.url()
  // 통화(같은 브라우저 두 탭 사이 WebRTC, 가짜 카메라). 탭마다 로그인 회원이 따로다.
  const bId = dmUrl.split('/chat/')[1]
  await A.goto(base + '/chat/' + bId); await A.waitForTimeout(300)
  ok('휴대폰 대화는 한 화면(목록 없이)', (await A.getByTestId('chat-split').count()) === 0)
  await B.getByTestId('call-video').click()
  await A.getByTestId('call-accept').waitFor({ timeout: 8000 }).catch(() => {})
  const gotIncoming = await A.getByTestId('call-accept').isVisible().catch(() => false)
  ok('통화 수신 알림', gotIncoming)
  if (gotIncoming) {
    await A.getByTestId('call-accept').click()
    await A.waitForFunction(() => document.querySelector('[data-testid=call-state]')?.getAttribute('data-state') === 'connected', null, { timeout: 15000 }).catch(() => {})
    ok('통화 연결(connected)', (await A.getByTestId('call-state').getAttribute('data-state').catch(() => '')) === 'connected')
    ok('통화 시간 표시', /^\d+:\d\d$/.test((await A.getByTestId('call-state').textContent().catch(() => '')) ?? ''))
    await A.getByTestId('call-mute').click(); ok('마이크 끄기', (await A.getByTestId('call-mute').getAttribute('aria-pressed')) === 'true')
    await A.getByTestId('call-camera').click(); ok('카메라 끄기', (await A.getByTestId('call-camera').getAttribute('aria-pressed')) === 'true')
    await A.getByTestId('call-flip').click(); await A.waitForTimeout(500)
    ok('카메라 전환 뒤에도 통화 유지', (await A.getByTestId('call-state').getAttribute('data-state').catch(() => '')) === 'connected')
    await B.getByTestId('call-hangup').click()
    await A.getByTestId('call-voice').waitFor({ timeout: 8000 }).catch(() => {})
    ok('상대가 끊으면 내 통화도 끝남', await A.getByTestId('call-voice').isVisible().catch(() => false))
    ok('통화 기록 메시지', await B.getByTestId('msg-call').first().waitFor({ timeout: 5000 }).then(() => true, () => false))
    // 거절: B가 걸고 A가 거절 → B는 '거절' 안내, 기록은 거절됨
    await B.getByTestId('call-voice').click()
    await A.getByTestId('call-decline').waitFor({ timeout: 8000 }).catch(() => {})
    await A.getByTestId('call-decline').click().catch(() => {})
    ok('거절하면 건 쪽에 안내', await B.getByTestId('call-declined').waitFor({ timeout: 8000 }).then(() => true, () => false))
    await B.waitForTimeout(800)
    ok('거절 기록', (await B.getByTestId('msg-call').allInnerTexts()).some((x) => x.includes('거절됨')))
    // 다른 화면에서 수신: A는 메인 화면, B가 걸면 A 화면 위에 수신 창 → 받기 → 대화방으로 가서 바로 연결
    await A.goto(base + '/'); await A.waitForTimeout(800)
    await B.getByTestId('call-voice').click()
    const ringShown = await A.getByTestId('ring-global').waitFor({ timeout: 8000 }).then(() => true, () => false)
    ok('다른 화면에서 통화 수신 창', ringShown)
    if (ringShown) {
      await A.getByTestId('ring-accept').click()
      await A.waitForFunction(() => document.querySelector('[data-testid=call-state]')?.getAttribute('data-state') === 'connected', null, { timeout: 15000 }).catch(() => {})
      ok('수신 창에서 받으면 대화방에서 연결', A.url().endsWith('/chat/' + bId) && (await A.getByTestId('call-state').getAttribute('data-state').catch(() => '')) === 'connected')
      await B.getByTestId('call-hangup').click(); await A.getByTestId('call-voice').waitFor({ timeout: 8000 }).catch(() => {})
    }
  }
  if (shots) await A.screenshot({ path: `${shots}/chat-mobile.png` })
  await A.goto(base + '/plaza'); if (shots) await A.screenshot({ path: `${shots}/plaza-mobile.png` })
  await A.setViewportSize({ width: 1280, height: 800 }); await A.goto(base + '/'); if (shots) await A.screenshot({ path: `${shots}/home-pc.png` })
  await A.goto(base + '/chat/' + bId); await A.getByTestId('chat-split').waitFor({ timeout: 5000 }).catch(() => {})
  ok('PC 대화: 왼쪽 목록 + 오른쪽 대화(지금 방 강조)', (await A.locator('.cm-side .cm-active').count()) === 1 && (await A.getByTestId('chat-input').isVisible()))
  ok('페이지 오류 없음', errors.length === 0); if (errors.length) console.log(errors)
} finally { await browser.close(); srv.kill() }
process.exit(results.every(([, p]) => p) ? 0 : 1)
