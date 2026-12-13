// 작업 그룹 판정기·종료 훅 시험(JOBI scripts/ci/work-group.test.mjs의 핵심 실증을 korea-site 판정기에 맞춰 옮김).
// 순수 판정 함수 + 가짜 gh(네트워크·열쇠 없음)로 실제 stop-gate·after-merge·complete를 실행한다.
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
// @ts-expect-error mjs
import { parseChecklist, evaluate, verdict, linkedIssues, tickMergedPr, tickOps, splitDecision, groupLinkProblems, pathsOverlap, itemKey, tickItem, linkedItem, fixAwaitingReview } from './work-group.mjs'
// @ts-expect-error mjs
import { endsWithPermissionAsk } from './ask-permission.mjs'

const ROOT = resolve(__dirname, '..')

describe('순수 판정(JOBI 판정 함수 그대로)', () => {
  const items = parseChecklist('- [x] 끝난 일\n- [ ] 지금 할 일\n- [ ] 승인 기다림 (대기: 대표 #7)\n- [ ] 외부 (대기: 외부)\n- [ ] 데이터 확보 (지속)\n<!-- - [ ] 주석 줄 -->')
  it('항목 분류', () => {
    expect(items.length).toBe(5)
    const ev = evaluate(items)
    expect(ev.exec.map((i: { text: string }) => i.text)).toEqual(['지금 할 일']); expect(ev.waiting.length).toBe(2); expect(ev.ongoing.length).toBe(1)
  })
  it('대기 항목이 가리키는 PR이 병합되면 실행 가능으로 풀림(승인 뒤 자동 재개)', () => expect(evaluate(items, { resolved: (n: number) => n === 7 }).exec.length).toBe(2))
  it('모두 끝나도 운영 검증 전에는 완료 아님 / 지속 업무는 완료 조건 아님 / 체크리스트 없으면 완료 아님', () => {
    expect(verdict(evaluate(parseChecklist('- [x] a\n- [x] b')), { total: 2, opsOk: false })).toBe('verify-pending')
    expect(verdict(evaluate(parseChecklist('- [x] a\n- [ ] c (지속)')), { total: 2, opsOk: true })).toBe('complete')
    expect(verdict(evaluate([]), { total: 0, opsOk: true })).toBe('continue')
  })
  it('PR 본문 그룹 연결(목록 줄 포함)·병합 기록', () => {
    expect(linkedIssues('- 작업 그룹: #12\nCloses #5')).toEqual([12, 5]); expect(linkedIssues('- 작업 그룹: 없음')).toEqual([])
    expect(tickMergedPr('- [ ] PR #12 병합\n- [ ] 다음 (대기: 병합 #12)', 12)).toMatch(/^- \[x\] PR #12 병합 — 병합됨\(자동 기록\)\n- \[ \] 다음 \(대기: 병합 #12\)$/)
    expect(tickMergedPr('- [ ] 승인 (대기: 대표 #12)', 12)).toMatch(/^- \[x\]/)
    expect(tickMergedPr('- [ ] 승인 (대기: 대표 #13)', 12)).toBe('- [ ] 승인 (대기: 대표 #13)')
  })
  it('운영 항목은 운영 배포 성공 근거가 채움', () => {
    const ev = evaluate(parseChecklist('- [x] 구현\n- [ ] 운영 배포 확인 (대기: 운영)'))
    expect([ev.exec.length, ev.waiting.length, ev.ops.length]).toEqual([0, 0, 1])
    expect(tickOps('- [ ] 운영 확인 (대기: 운영)', '운영 검사 성공(abc1234)')).toMatch(/^- \[x\] 운영 확인 \(대기: 운영\) — 운영 검사 성공\(abc1234\)\(자동 기록\)$/)
  })
})

const FAKE = String.raw`#!/usr/bin/env node
const fs = require('fs'), dir = process.env.FAKE_DIR
const st = JSON.parse(fs.readFileSync(dir + '/state.json', 'utf8'))
const save = () => fs.writeFileSync(dir + '/state.json', JSON.stringify(st))
const a = process.argv.slice(2); let method = 'GET', path = '', f = {}
for (let i = 1; i < a.length; i++) { if (a[i] === '-X') method = a[++i]; else if (a[i] === '-f') { const [k, ...v] = a[++i].split('='); f[k] = v.join('=') } else path = a[i] }
const out = (o) => { process.stdout.write(JSON.stringify(o)); process.exit(0) }
const p = path.replace(/^repos\/o\/r\//, '')
const issue = (n) => st.issues.find((i) => i.number === n)
let m
if (method === 'GET' && p.startsWith('issues?labels=work-group')) out(st.issues.filter((i) => i.state === 'open' && i.labels.some((l) => l.name === 'work-group')))
if (method === 'GET' && p.startsWith('issues?labels=ai-task')) out([])
if (method === 'GET' && p.startsWith('pulls?state=open')) out(st.pulls.filter((x) => x.state === 'open'))
if (method === 'GET' && (m = p.match(/^pulls\/(\d+)\/reviews/))) out([{ state: 'APPROVED', user: { login: 'KHOAILANG0926' }, submitted_at: '2026-12-11T00:00:00Z' }])
if (method === 'GET' && (m = p.match(/^pulls\/(\d+)$/))) { const x = st.pulls.find((q) => q.number === +m[1]); x ? out(x) : (process.stderr.write('404'), process.exit(1)) }
if (method === 'GET' && (m = p.match(/^issues\/(\d+)$/))) { const x = issue(+m[1]); x ? out(x) : (process.stderr.write('404'), process.exit(1)) }
if (method === 'GET' && (m = p.match(/^commits\/(\w+)\/check-runs/))) out({ check_runs: st.checks[m[1]] ?? [] })
if (method === 'GET' && (m = p.match(/^pulls\/(\d+)\/files/))) out((st.files ?? {})[m[1]] ?? [])
if (method === 'GET' && (m = p.match(/^issues\/(\d+)\/comments/))) out((st.comments[m[1]] ?? []).map((b) => ({ body: b })))
if (method === 'POST' && (m = p.match(/^issues\/(\d+)\/labels$/))) { const x = issue(+m[1]); for (const a2 of a) { const mm = String(a2).match(/^labels\[\]=(.*)$/); if (mm && !x.labels.some((l) => l.name === mm[1])) x.labels.push({ name: mm[1] }) } save(); out({}) }
if (method === 'DELETE' && (m = p.match(/^issues\/(\d+)\/labels\/(.+)$/))) { const x = issue(+m[1]); x.labels = x.labels.filter((l) => l.name !== m[2]); save(); out({}) }
if (method === 'PATCH' && (m = p.match(/^issues\/(\d+)$/))) { const x = issue(+m[1]); Object.assign(x, f.body !== undefined ? { body: f.body } : {}, f.state ? { state: f.state } : {}); save(); out(x) }
if (method === 'POST' && (m = p.match(/^issues\/(\d+)\/comments$/))) { (st.comments[m[1]] ??= []).push(f.body); save(); out({}) }
process.stderr.write('미지원: ' + method + ' ' + p); process.exit(1)
`

function setup(state: object) {
  const dir = mkdtempSync(join(tmpdir(), 'wg-'))
  writeFileSync(join(dir, 'gh'), FAKE); chmodSync(join(dir, 'gh'), 0o755)
  writeFileSync(join(dir, 'state.json'), JSON.stringify({ comments: {}, checks: {}, ...state }))
  const env = { ...process.env, WG_GH: join(dir, 'gh'), FAKE_DIR: dir, REPO: 'o/r' }
  const run = (...args: string[]) => spawnSync(process.execPath, [join(ROOT, 'scripts/work-group.mjs'), ...args], { encoding: 'utf8', env })
  const st = () => JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
  return { dir, env, run, st }
}
const grp = (number: number, body: string, labels = ['work-group']) => ({ number, title: `그룹 ${number}`, body, state: 'open', labels: labels.map((name) => ({ name })) })

describe('종료 게이트(실제 stop-gate 실행)', () => {
  it('실행 가능 항목이 있으면 막고(종료 코드 2) 목록을 돌려줌', () => {
    const t = setup({ issues: [grp(1, '- [x] a\n- [ ] 해야 할 일')], pulls: [] })
    const r = t.run('stop-gate'); expect(r.status).toBe(2); expect(r.stdout).toContain('해야 할 일')
  })
  it('막힌 항목(대기)만 남으면 통과, 사유가 표시됨', () => {
    const t = setup({ issues: [grp(1, '- [x] a\n- [ ] 승인 (대기: 대표 #9)')], pulls: [{ number: 9, state: 'open', merged: false }] })
    const r = t.run('stop-gate'); expect(r.status).toBe(0); expect(r.stdout).toContain('(대기)')
  })
  it('그룹이 연결된 열린 PR의 필수 검사가 실패하면 막음, 다시 돌려 통과하면 풀림', () => {
    const pr = { number: 3, state: 'open', merged: false, body: '- 작업 그룹: #1', labels: [], head: { sha: 'aaa' } }
    const t = setup({ issues: [grp(1, '- [x] a')], pulls: [pr], checks: { aaa: [{ name: 'checks', conclusion: 'failure', started_at: '2026-12-11T00:00:00Z' }] } })
    expect(t.run('stop-gate').status).toBe(2)
    const t2 = setup({ issues: [grp(1, '- [x] a')], pulls: [pr], checks: { aaa: [{ name: 'checks', conclusion: 'failure', started_at: '2026-12-11T00:00:00Z' }, { name: 'checks', conclusion: 'success', started_at: '2026-12-11T01:00:00Z' }] } })
    expect(t2.run('stop-gate').status).toBe(0)
  })
  it('조회 실패는 막지 않음', () => {
    const t = setup({ issues: [], pulls: [] })
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts/work-group.mjs'), 'stop-gate'], { encoding: 'utf8', env: { ...t.env, WG_GH: '/nonexistent/gh' } })
    expect(r.status).toBe(3); expect(r.stderr).toContain('work-group stop-gate')   // 막지는 않지만(2 아님) '확인 못 함'을 알려 훅이 큐에 넘긴다
  })
  it('실제 Stop 훅이 판정기 결과대로 막고, 3번 뒤 통과', () => {
    const t = setup({ issues: [grp(1, '- [ ] 해야 할 일')], pulls: [] })
    const sid = `t${Date.now()}`
    const hook = () => spawnSync(process.execPath, [join(ROOT, '.claude/hooks/stop-gate.mjs')], { encoding: 'utf8', input: JSON.stringify({ session_id: sid }), env: { ...t.env, CLAUDE_PROJECT_DIR: ROOT } })
    const codes = [hook().status, hook().status, hook().status, hook().status]
    expect(codes).toEqual([2, 2, 2, 0])
  })
})

describe('병합 뒤 자동 재개·완료 판정', () => {
  it('after-merge: 그룹을 닫지 않고 병합 기록을 남기고 항목을 완료 표시', () => {
    const t = setup({ issues: [grp(1, '- [ ] PR #8 병합\n- [ ] 다음 일')], pulls: [{ number: 8, state: 'closed', merged: true, title: '일부', body: '- 작업 그룹: #1' }] })
    const r = t.run('after-merge', '--pr', '8'); expect(r.status).toBe(0)
    const s = t.st(); expect(s.issues[0].state).toBe('open'); expect(s.issues[0].body).toContain('[x] PR #8 병합'); expect(s.comments['1'][0]).toContain('승인·병합 기록')
  })
  it('승인 대기 항목은 승인된 PR 병합 뒤 자동 완료, 다음 항목은 실행 가능', () => {
    const t = setup({ issues: [grp(1, '- [ ] 승인 (대기: 대표 #8)\n- [ ] 병합 뒤 할 일 (대기: 병합 #8)')], pulls: [{ number: 8, state: 'closed', merged: true, title: 't', body: '- 작업 그룹: #1' }] })
    t.run('after-merge', '--pr', '8'); expect(t.st().issues[0].body).toContain('[x] 승인')
    expect(t.run('stop-gate').stdout).toContain('병합 뒤 할 일')
  })
  it('complete: 운영 배포 성공 근거가 없으면 닫지 않고, 있고 모든 항목이 끝났으면 닫음(운영 항목도 자동 완료)', () => {
    const t = setup({ issues: [grp(1, '- [x] 구현\n- [ ] 운영 확인 (대기: 운영)'), grp(2, '- [ ] 남은 일')], pulls: [] })
    t.run('complete'); expect(t.st().issues[0].state).toBe('open')
    t.run('complete', '--ops-ok', '--sha', 'abcdef1', '--run', '77')
    const s = t.st(); expect(s.issues[0].state).toBe('closed'); expect(s.issues[0].body).toContain('[x] 운영 확인'); expect(s.issues[1].state).toBe('open')
  })
  it('PR 병합만으로는 그룹이 닫히지 않음(verify-pending)', () => {
    const t = setup({ issues: [grp(1, '- [ ] PR #8 병합\n- [ ] 운영 확인 (대기: 운영)')], pulls: [{ number: 8, state: 'closed', merged: true, title: 't', body: '- 작업 그룹: #1' }] })
    t.run('after-merge', '--pr', '8'); expect(t.st().issues[0].state).toBe('open')
  })
})

describe('작업 큐 착수 판정(pickable)', () => {
  const plain = (number: number, title: string, body = '') => ({ number, title, body, state: 'open', labels: [{ name: 'ai-task' }] })
  it('작업 그룹 소속이 아닌 단독 이슈는 시작(코드 0)', () => { const t = setup({ issues: [plain(5, '무관한 단독 작업')], pulls: [] }); expect(t.run('pickable', '--issue', '5').status).toBe(0) })
  it('`작업 그룹: #N`을 적은 새 이슈는 그 그룹 체크리스트에 통합하고 닫음(코드 3)', () => {
    const t = setup({ issues: [grp(1, '- [x] a'), plain(5, '추가 지시', '- 작업 그룹: #1')], pulls: [] })
    expect(t.run('pickable', '--issue', '5').status).toBe(3); const s = t.st(); expect(s.issues[0].body).toContain('#5 추가 지시'); expect(s.issues[1].state).toBe('closed')
  })
  it('같은 목적으로 보이는 이슈는 보류(코드 4), `작업 그룹: 없음`이면 시작', () => {
    const base = { issues: [grp(1, '- [ ] x'), plain(5, '브랜드 채용관 로고 확보 확대')], pulls: [] }; base.issues[0].title = '브랜드 채용관 로고 확보'
    expect(setup(base).run('pickable', '--issue', '5').status).toBe(4)
    const ok = { issues: [grp(1, '- [ ] x'), plain(5, '브랜드 채용관 로고 확보 확대', '- 작업 그룹: 없음')], pulls: [] }; ok.issues[0].title = '브랜드 채용관 로고 확보'
    expect(setup(ok).run('pickable', '--issue', '5').status).toBe(0)
  })
  it('그룹 이슈: 실행 가능 항목이 있으면 시작(0), 막힌 것만 남으면 시작 안 함(5), 같은 그룹을 가리키는 열린 PR(승인 대기)이 있어도 독립 항목이 있으면 시작(0 — 자동 재개를 건너뛰지 않음)', () => {
    expect(setup({ issues: [grp(1, '- [ ] 할 일')], pulls: [] }).run('pickable', '--issue', '1').status).toBe(0)
    expect(setup({ issues: [grp(1, '- [x] a\n- [ ] 승인 (대기: 대표 #9)')], pulls: [{ number: 9, state: 'open', merged: false }] }).run('pickable', '--issue', '1').status).toBe(5)
    expect(setup({ issues: [grp(1, '- [ ] 할 일')], pulls: [{ number: 4, state: 'open', merged: false, body: '- 작업 그룹: #1', labels: [], head: { sha: 'x' } }] }).run('pickable', '--issue', '1').status).toBe(0)
  })
  it('순수 판정: 통합·보류·별개 선언, PR 본문 그룹 연결', () => {
    expect(splitDecision({ number: 2, title: '아무 관계 없는 작업', body: '' }, [{ number: 1, title: '브랜드 채용관 로고 확보' }]).action).toBe('ok')
    expect(groupLinkProblems('- 요청: x', [{ number: 10, title: '그룹' }]).length).toBe(1); expect(groupLinkProblems('- 작업 그룹: 없음', [{ number: 10, title: '그룹' }])).toEqual([])
  })
})

describe('허락 묻기 차단(JOBI ask-permission 그대로)', () => {
  it('허락을 구하는 질문은 막고, 승인 요청·일반 문장은 막지 않음', () => {
    expect(endsWithPermissionAsk('다음 단계로 진행할까요?')).toBe(true)
    expect(endsWithPermissionAsk('PR #5를 Approve 해 주세요. 병합할까요?')).toBe(false)
    expect(endsWithPermissionAsk('다음 단계를 진행합니다.')).toBe(false)
  })
})

describe('작업 연속성: 순차·독립 진행(범위), 자동 재개, 반복 실패 보류', () => {
  it('경로 겹침 판정', () => { expect(pathsOverlap('src/a', 'src/a/b.ts')).toBe(true); expect(pathsOverlap('src/a/', 'src/a')).toBe(true); expect(pathsOverlap('src/a', 'src/ab/c.ts')).toBe(false) })
  it('승인 대기 PR이 고치는 범위와 겹치는 항목만 순차로 미루고, 겹치지 않는 독립 항목은 계속 실행 가능', () => {
    const items = parseChecklist('- [ ] 같은 파일 수정 (범위: scripts/approval-gate.mjs)\n- [ ] 독립 작업 (범위: docs/, src/lib/x.ts)\n- [ ] 범위 미지정')
    const ev = evaluate(items, { busyPaths: ['scripts/approval-gate.mjs'] })
    expect(ev.serial.map((i: { text: string }) => i.text)).toEqual(['같은 파일 수정 (범위: scripts/approval-gate.mjs)'])
    expect(ev.exec.length).toBe(2); expect(verdict(ev, { total: 3 })).toBe('continue')
  })
  it('실제 stop-gate: 겹치는 PR이 열려 있어도 독립 항목이 남아 있으면 막고, 겹치는 항목만 남으면 통과', () => {
    const pr = { number: 9, state: 'open', merged: false, body: '', labels: [], head: { sha: 'zzz' } }
    const files = { 9: [{ filename: 'scripts/approval-gate.mjs' }] }
    const both = setup({ issues: [grp(1, '- [ ] 같은 파일 (범위: scripts/approval-gate.mjs)\n- [ ] 독립 일 (범위: docs/)')], pulls: [pr], files })
    const r = both.run('stop-gate'); expect(r.status).toBe(2); expect(r.stdout).toContain('독립 일'); expect(r.stdout).not.toMatch(/^작업 그룹 #1 그룹 1: - \[ \] 같은 파일/m)
    const only = setup({ issues: [grp(1, '- [ ] 같은 파일 (범위: scripts/approval-gate.mjs)')], pulls: [pr], files })
    const r2 = only.run('stop-gate'); expect(r2.status).toBe(0); expect(r2.stdout).toContain('순차')
  })
  it('resume: 같은 그룹을 가리키는 열린 PR이 있어도 실행 가능 항목이 있으면 큐에 되돌림', () => {
    const t = setup({ issues: [grp(1, '- [ ] 독립 일\n- [ ] 승인 (대기: 대표 #4)')], pulls: [{ number: 4, state: 'open', merged: false, body: '- 작업 그룹: #1', labels: [], head: { sha: 'x' } }] })
    expect(t.run('resume').stdout).toContain('#1'); expect(t.st().issues[0].labels.map((l: { name: string }) => l.name)).toContain('ai-task')
  })
  it('resume: 실행 가능 항목이 남은 그룹을 큐(ai-task)에 되돌림 — 이미 라벨이 있거나 대기뿐이면 건드리지 않음', () => {
    const t = setup({ issues: [grp(1, '- [ ] 해야 할 일'), grp(2, '- [ ] 승인 (대기: 대표 #9)'), grp(3, '- [ ] 또 일', ['work-group', 'ai-task'])], pulls: [{ number: 9, state: 'open', merged: false }] })
    const r = t.run('resume'); expect(r.status).toBe(0); expect(r.stdout).toContain('#1')
    const s = t.st(); expect(s.issues[0].labels.map((l: { name: string }) => l.name)).toContain('ai-task'); expect(s.issues[1].labels.map((l: { name: string }) => l.name)).not.toContain('ai-task')
  })
  it('실제 Stop 훅: 3번 막은 뒤 통과하면서 남은 항목을 큐로 넘김 / 조회 실패도 방치하지 않음(알림)', () => {
    const t = setup({ issues: [grp(1, '- [ ] 해야 할 일')], pulls: [] })
    const sid = `r${Date.now()}`
    const hook = (env = t.env) => spawnSync(process.execPath, [join(ROOT, '.claude/hooks/stop-gate.mjs')], { encoding: 'utf8', input: JSON.stringify({ session_id: sid }), env: { ...env, CLAUDE_PROJECT_DIR: ROOT } })
    hook(); hook(); hook(); const last = hook()
    expect(last.status).toBe(0); expect(last.stderr).toContain('작업 큐로 넘겼습니다'); expect(t.st().issues[0].labels.map((l: { name: string }) => l.name)).toContain('ai-task')
    const fail = hook({ ...t.env, WG_GH: '/nonexistent/gh' } as typeof t.env)
    expect(fail.status).toBe(0)
  })
  it('같은 원인으로 2번 실패하면 그 항목만 보류하고 다음 항목이 실행 가능으로 남음(그룹)', () => {
    const t = setup({ issues: [grp(1, '- [ ] 첫 일\n- [ ] 둘째 일', ['work-group', 'ai-task', 'ai-task-running'])], pulls: [] })
    const a = t.run('record-failure', '--issue', '1', '--cause', 'claude-task/열쇠 확인'); expect(a.status).toBe(0); expect(a.stdout).toContain('실패 기록')
    expect(t.st().issues[0].body).not.toContain('보류'); expect(t.st().issues[0].labels.map((l: { name: string }) => l.name)).not.toContain('ai-task-running')
    const b = t.run('record-failure', '--issue', '1', '--cause', 'claude-task/열쇠 확인'); expect(b.stdout).toContain('보류')
    const body = t.st().issues[0].body as string
    expect(body).toMatch(/- \[ \] 첫 일 \(대기: 외부 · 반복 실패 보류/); expect(body).toMatch(/- \[ \] 둘째 일$/m)
    const g = t.run('stop-gate'); expect(g.status).toBe(2); expect(g.stdout).toContain('둘째 일'); expect(g.stdout).not.toMatch(/그룹 1: - \[ \] 첫 일/)
  })
  it('원인이 다르면 보류하지 않음 / 단순 이슈는 ai-task 라벨을 떼고 ai-task-hold', () => {
    const t = setup({ issues: [grp(1, '- [ ] 일', ['work-group', 'ai-task-running'])], pulls: [] })
    t.run('record-failure', '--issue', '1', '--cause', 'a'); const r = t.run('record-failure', '--issue', '1', '--cause', 'b'); expect(r.stdout).toContain('실패 기록'); expect(t.st().issues[0].body).not.toContain('보류')
    const u = setup({ issues: [{ number: 5, title: '단순', body: '지시', state: 'open', labels: [{ name: 'ai-task' }, { name: 'ai-task-running' }] }], pulls: [] })
    u.run('record-failure', '--issue', '5', '--cause', 'x'); u.run('record-failure', '--issue', '5', '--cause', 'x')
    const names = u.st().issues[0].labels.map((l: { name: string }) => l.name); expect(names).toContain('ai-task-hold'); expect(names).not.toContain('ai-task'); expect(names).not.toContain('ai-task-running')
  })
})

describe('같은 작업 항목 키로 판정·실행·실패·완료가 이어짐', () => {
  it('키는 상태 표시(대기·범위·병합 기록)와 무관하고 항목마다 다름', () => {
    expect(itemKey('해야 할 일')).toBe(itemKey('해야 할 일 (범위: a/b) (대기: 외부 · 반복 실패 보류: x) — 병합됨(자동 기록)')); expect(itemKey('해야 할 일')).not.toBe(itemKey('다른 일'))
  })
  it('next-item이 고른 항목의 키로 PR 본문 연결 → 병합 때 그 항목만 완료', () => {
    const t = setup({ issues: [grp(1, '- [ ] 첫 일\n- [ ] 둘째 일')], pulls: [{ number: 8, state: 'closed', merged: true, title: 't', body: `- 작업 그룹: #1\n- 작업 항목: ${itemKey('둘째 일')}` }] })
    expect(t.run('next-item', '--issue', '1').stdout.split('\t')[0]).toBe(itemKey('첫 일'))
    t.run('after-merge', '--pr', '8'); const b = t.st().issues[0].body as string
    expect(b).toMatch(/- \[ \] 첫 일$/m); expect(b).toMatch(/- \[x\] 둘째 일 — PR #8 병합됨/); expect(linkedItem(`- 작업 항목: ${itemKey('x')}`)).toBe(itemKey('x'))
  })
  it('실패 보류는 큐가 실제로 고른 항목(키)을 보류하고 첫 항목이 아니어도 그 항목이 대상', () => {
    const t = setup({ issues: [grp(1, '- [ ] 첫 일\n- [ ] 둘째 일')], pulls: [] })
    const k = itemKey('둘째 일'); t.run('record-failure', '--issue', '1', '--cause', 'c', '--item', k); t.run('record-failure', '--issue', '1', '--cause', 'c', '--item', k)
    const b = t.st().issues[0].body as string; expect(b).toMatch(/- \[ \] 둘째 일 \(대기: 외부 · 반복 실패 보류/); expect(b).toMatch(/- \[ \] 첫 일$/m)
  })
})

describe('같은 항목을 두 번 시작하지 않음·그룹 시작 표시 해제', () => {
  it('열린 PR 본문에 같은 작업 항목 키가 있으면 그 항목은 수행 중(순차) — 독립 항목만 다음으로', () => {
    const pr = { number: 4, state: 'open', merged: false, body: `- 작업 그룹: #1\n- 작업 항목: ${itemKey('첫 일')}`, labels: [], head: { sha: 'x' } }
    const t = setup({ issues: [grp(1, '- [ ] 첫 일\n- [ ] 둘째 일')], pulls: [pr] })
    expect(t.run('next-item', '--issue', '1').stdout.split('\t')[0]).toBe(itemKey('둘째 일'))
    const only = setup({ issues: [grp(1, '- [ ] 첫 일')], pulls: [pr] }); expect(only.run('pickable', '--issue', '1').status).toBe(5)   // 실행 가능한 독립 항목 없음 → 큐가 같은 일을 또 시작하지 않음
  })
  it('release: 그룹의 ai-task-running만 풀고 단순 이슈는 그대로', () => {
    const t = setup({ issues: [grp(1, '- [ ] 일', ['work-group', 'ai-task-running']), { number: 5, title: '단순', body: '', state: 'open', labels: [{ name: 'ai-task-running' }] }], pulls: [] })
    t.run('release', '--issue', '1'); t.run('release', '--issue', '5')
    expect(t.st().issues[0].labels.map((l: { name: string }) => l.name)).not.toContain('ai-task-running'); expect(t.st().issues[1].labels.map((l: { name: string }) => l.name)).toContain('ai-task-running')
  })
})

describe('수정 커밋이 올라간 지적 수정 항목은 재검증 대기', () => {
  const text = 'PR #47 독립 검증 지적 수정(62c6565) — 지적 수정'
  it('끝 커밋이 바뀌었으면 재검증 대기(true), 같으면 아직 수정 필요(false), PR이 안 열려 있으면 false', () => {
    expect(fixAwaitingReview(text, new Map([[47, 'a1b2c3d4e5']]))).toBe(true)
    expect(fixAwaitingReview(text, new Map([[47, '62c6565f00']]))).toBe(false)
    expect(fixAwaitingReview(text, new Map())).toBe(false)
    expect(fixAwaitingReview('다른 항목', new Map([[47, 'a1']]))).toBe(false)
  })
  it('evaluate: 재검증 대기 항목은 순차(serial)로 빠져 큐가 중복 시작하지 않음', () => {
    const items = parseChecklist('- [ ] ' + text)
    const r = evaluate(items, { prHeads: new Map([[47, 'a1b2c3d4e5']]) })
    expect(r.serial.length).toBe(1); expect(r.exec.length).toBe(0)
  })
})

describe('일반 작업 판정(taskHold)·통합 때 대표 결정 대기 유지', () => {
  const g = (o: Record<string, unknown> = {}) => ({ number: 5, state: 'open', title: '작업', labels: [] as { name: string }[], body: '', ...o })
  it('단독 이슈: 표시가 없을 때만 일반 작업', async () => {
    const { taskHold } = await import('./work-group.mjs')
    expect(taskHold(g())).toBe(null)
    expect(taskHold(null)).toContain('확인할 수 없음'); expect(taskHold(g({ pull_request: {} }))).toContain('확인할 수 없음'); expect(taskHold(g({ state: 'closed' }))).toContain('닫힘')
    expect(taskHold(g({ labels: [{ name: 'needs-lee' }] }))).toContain('needs-lee'); expect(taskHold(g({ labels: ['needs-lee'] }))).toContain('needs-lee')
    expect(taskHold(g({ title: '기능 (대기: 대표)' }))).toContain('제목'); expect(taskHold(g({ body: '대표 결정 대기' }))).toContain('본문')
    expect(taskHold(g({ body: '<!-- (대기: 대표) -->\n설명' }))).toBe(null)   // 주석 안은 기존 파서와 같이 무시
  })
  it('그룹(라벨 또는 체크리스트): 큐가 정한 항목이 지금도 실행 가능할 때만', async () => {
    const { taskHold, itemKey } = await import('./work-group.mjs')
    const body = '- [ ] A\n- [x] B\n- [ ] C (대기: 대표 #3)\n- [ ] D (대기: 검사)\n- [ ] E 대표 승인 필요'
    const grp = g({ labels: [{ name: 'work-group' }], body })
    expect(taskHold(grp, itemKey('A'))).toBe(null)
    expect(taskHold(grp, '')).toContain('기록 없음'); expect(taskHold(grp, 'ffffffff')).toContain('찾을 수 없음'); expect(taskHold(grp, itemKey('B'))).toContain('완료')
    for (const t of ['C (대기: 대표 #3)', 'D (대기: 검사)', 'E 대표 승인 필요']) expect(taskHold(grp, itemKey(t))).toContain('대기 중')
    expect(taskHold(g({ body }), itemKey('A'))).toBe(null); expect(taskHold(g({ body }), '')).toContain('기록 없음')   // 그룹 라벨이 없어도 체크리스트가 있으면 같은 기준
    expect(taskHold(g({ labels: [{ name: 'work-group' }], body: '- [ ] A\n모든 PR은 Draft' }), itemKey('A'))).toContain('Draft')
  })
  it('통합: 대표 결정 대기 이슈는 그룹 항목에 (대기: 대표)로 옮겨 적는다 — 큐가 집지 않고 일반 작업도 아니다', async () => {
    const { integratedLine, parseChecklist, evaluate, taskHold, itemKey } = await import('./work-group.mjs')
    expect(integratedLine(g({ title: '일반' }))).toBe('- [ ] #5 일반 (통합된 추가 지시)')
    for (const o of [{ labels: [{ name: 'needs-lee' }] }, { title: '기능 (대표 결정 대기)' }, { body: '(대기: 대표)' }]) {
      const line = integratedLine(g(o)); expect(line).toContain('(대기: 대표)')
      const items = parseChecklist(line); expect(evaluate(items).exec.length).toBe(0); expect(evaluate(items).waiting.length).toBe(1)
      expect(taskHold(g({ number: 41, labels: [{ name: 'work-group' }], body: line }), itemKey(items[0].text))).toContain('대기 중')
    }
  })
})
