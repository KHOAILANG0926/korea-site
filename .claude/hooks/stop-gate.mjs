#!/usr/bin/env node
// (JOBI .claude/hooks/stop-gate.mjs를 옮긴 것) Lee 2026-12-04 「프로세스 통합 및 강제화」 B: 세션을 끝내려 할 때 실행 가능한 미완료 항목이 있으면 막는다(CLAUDE.md 「작업 종료 게이트」를 문서가 아니라 훅으로 강제).
// Stop 훅: 판정은 scripts/work-group.mjs stop-gate 한 곳(작업 큐·병합 봇과 같은 판정기). 실행 가능 항목 → 종료 코드 2 + 목록(stderr)을 Claude에게 돌려준다.
// 무한 반복 방지: 같은 세션에서 3번 막은 뒤에는 통과시키고, 그때 남은 항목을 보고에 적어야 한다(대기 사유 표시 방법은 아래 안내에 있음).
// 조회 실패(gh 없음·네트워크·권한)는 위험 판정이 아니다 — 막지 않는다.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

let input = {}
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}') } catch { process.exit(0) }
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd()
const script = join(root, 'scripts/work-group.mjs')
if (!existsSync(script)) process.exit(0)

const counterFile = join(tmpdir(), `korea-stop-gate-${String(input.session_id ?? 'x').replace(/[^\w-]/g, '')}.count`)
let count = 0
try { count = Number(readFileSync(counterFile, 'utf8')) || 0 } catch { /* 처음 */ }

const r = spawnSync(process.execPath, [script, 'stop-gate'], { cwd: root, encoding: 'utf8', timeout: 60000 })

// 자율 완주(#988) 강제(Lee 2026-12-06, #1425): 진행 중인 일(실행 가능 항목 또는 내 브랜치의 열린 PR)이 있는데
// 마지막 응답이 허락을 구하는 질문이면 막는다. 대표 전용 시점(Approve·운영 DB 전환 dry-run 등)은 판정 함수가 예외로 둔다.
async function askBlock() {
  try {
    if (!input.transcript_path || !existsSync(input.transcript_path)) return ''
    const { endsWithPermissionAsk, lastAssistantText } = await import(pathToFileURL(join(root, 'scripts/ask-permission.mjs')).href)
    if (!endsWithPermissionAsk(lastAssistantText(readFileSync(input.transcript_path, 'utf8')))) return ''
    if (r.status !== 2) {
      const br = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()
      const pr = spawnSync('gh', ['api', `repos/{owner}/{repo}/pulls?head={owner}:${br}&state=open`, '--jq', 'length'], { cwd: root, encoding: 'utf8', timeout: 20000 })
      if (!br || br === 'master' || pr.status !== 0 || Number(pr.stdout.trim()) < 1) return ''
    }
    return '마지막 응답이 허락을 구하는 질문입니다. Lee 지시(2026-12-11 "더이상 물어보지 말고 계속진행"): 대표에게 묻는 시점은 승인(Approve) 요청뿐입니다. 묻지 말고 다음 단계(코드·검증·PR·검사)를 실행하세요.'
  } catch { return '' } // 판정 실패는 막지 않는다
}
const ask = await askBlock()
if (ask && count < 3) {
  try { writeFileSync(counterFile, String(count + 1)) } catch { /* 무시 */ }
  process.stderr.write(`[작업 종료 게이트] ${ask} (${count + 1}/3)\n`)
  process.exit(2)
}
// 종료 뒤에도 일이 방치되지 않게: 통과시키는 모든 경우(조회 실패·3번 막은 뒤)에 기존 작업 큐가 이어받도록 `resume`(ai-task 라벨 복귀)을 부른다.
// 실행 주체는 이 세션이 아니라 GitHub Actions의 작업 큐(라벨 이벤트·3시간 예약·운영 배포 성공 뒤)다.
const handOff = () => { const q = spawnSync(process.execPath, [script, 'resume'], { cwd: root, encoding: 'utf8', timeout: 60000 }); return String(q.stdout).trim() }
if (r.status === 3) {
  process.stderr.write(`[작업 종료 게이트] 작업 그룹을 조회하지 못해 미완료 여부를 확인하지 못했습니다 — 종료는 막지 않고, 큐(3시간 예약)가 이어받아 확인합니다.\n`)
  process.exit(0)
}
if (r.status !== 2) process.exit(0)
if (count >= 3) {
  const moved = handOff()
  process.stderr.write(`[작업 종료 게이트] 같은 세션에서 3번 막았으므로 이번에는 통과합니다. 남은 실행 가능 항목은 작업 큐로 넘겼습니다${moved ? `(${moved.replace(/\n/g, '; ')})` : ''} — 최종 보고에 그대로 적으세요.\n`)
  process.exit(0)
}
try { writeFileSync(counterFile, String(count + 1)) } catch { /* 기록 실패는 무시 */ }
process.stderr.write(`[작업 종료 게이트] 실행 가능한 미완료 항목이 있어 끝낼 수 없습니다(${count + 1}/3):\n${String(r.stdout).trim()}\n` +
  '→ 먼저 실행하세요. 막힌 항목(대표 승인·검사·병합·예약·외부 실행 대기)만 이슈 체크리스트에 `(대기: 대표|검사|병합|예약|외부 #번호)`로 표시하면 종료가 허용됩니다.\n')
process.exit(2)
