// 비밀키 최소 범위 회귀 시험: 이전 지적(변수 전체 복호화 조회·GITHUB_ENV 전달)이 다시 들어오지 않게 워크플로 실제 내용을 검사한다.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const DIR = resolve(__dirname, '../.github/workflows')
const files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).map((f) => [f, readFileSync(join(DIR, f), 'utf8')] as const)

describe('Vercel 변수는 필요한 하나만 복호화', () => {
  it('어떤 워크플로도 변수 목록 조회에 decrypt=true를 쓰지 않음', () => { for (const [f, t] of files) expect(t, f).not.toMatch(/\/env\?[^"\s]*decrypt=true/) })
  it('Claude 열쇠: 목록은 복호화 없이 id만, 값은 id 한 건 조회로만 읽음', () => {
    const t = readFileSync(join(DIR, 'claude-task.yml'), 'utf8')
    expect(t).toMatch(/projects\/korea-site\/env\?teamId=/); expect(t).toMatch(/projects\/korea-site\/env\/\$eid\?teamId=/)
    expect(t).not.toMatch(/>>\s*"?\$GITHUB_ENV/); expect(t).toContain('echo "key=$k" >> "$GITHUB_OUTPUT"')
  })
  it('vercel pull(변수 전체를 파일로 받음)을 큐 워크플로에 쓰지 않음', () => { expect(readFileSync(join(DIR, 'claude-task.yml'), 'utf8')).not.toMatch(/vercel(@\S+)?\s+pull/) })
})

describe('독립 검증 장치가 워크플로·게이트에 실제로 연결', () => {
  const t = readFileSync(join(DIR, 'claude-task.yml'), 'utf8')
  it('검증 잡은 읽기 전용(쓰기 토큰·id-token 없음)이고 게시는 별도 잡(claude 앱 토큰)', () => {
    const review = t.slice(t.indexOf('\n  review:'), t.indexOf('\n  review-publish:'))
    expect(review).toContain('contents: read'); expect(review).not.toMatch(/id-token|contents: write|pull-requests: write|issues: write/)
    expect(t.slice(t.indexOf('\n  review-publish:'))).toContain('id-token: write'); expect(t).toContain('claude-publish.mjs review')
  })
  it('실행 이름이 게이트가 찾는 이름과 같음', () => { expect(t).toContain("format('독립 검증 PR #{0}', inputs.review_pr)") })
  it('검증 실행이 끝나면 게이트가 바로 다시 판정(workflow_run에 claude-task 포함)', () => expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/workflows: \[[^\]]*claude-task[^\]]*\]/))
  it('비공개 저장소: PR 커밋은 인증 있는 checkout으로 받고(인증 없는 git fetch 금지), 검증 기준 규정은 master 사본', () => {
    const review = t.slice(t.indexOf('\n  review:'), t.indexOf('\n  review-publish:'))
    expect(review).not.toMatch(/git fetch[^\n]*head_sha/); expect(review).toMatch(/uses: actions\/checkout@v4\n\s+with:\n\s+ref: \$\{\{ steps\.guard\.outputs\.head_sha \}\}/); expect(review).toContain('master-CLAUDE.md')
  })
  it('수정은 원래 PR 브랜치에(fix_pr), 큐 PR 본문 항목 키와 그룹 시작 표시 해제가 연결', () => { expect(t).toContain('fix_pr'); expect(t).toContain('--fix-pr'); expect(t).toContain('--item'); expect(t).toContain('work-group.mjs release') })
  it('큐 작업: master 체크아웃 → 기준 사본 보관 → (수정이면) PR 끝 커밋 체크아웃 순서, 게시 잡은 인증 checkout(git fetch·worktree 없음)', () => {
    const task = t.slice(t.indexOf('\n  claude-task:'), t.indexOf('\n  task-publish:'))
    const a = task.indexOf('git archive HEAD scripts'), b = task.indexOf("steps.fix.outputs.sha != ''")
    expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a); expect(task).not.toContain('trusted-src')
    const pub = t.slice(t.indexOf('\n  task-publish:'), t.indexOf('\n  review:'))
    expect(pub).toMatch(/path: pr/); expect(pub).not.toMatch(/git fetch|git worktree/)
  })
  it('실패 이중 기록 방지(task-done은 Claude 단계가 성공했을 때만) · review 작업 폴더 CLAUDE.md는 master 사본', () => {
    expect(t).toContain('CLAUDE_RESULT: ${{ needs.claude-task.result }}'); expect(t).toContain('[ "$CLAUDE_RESULT" != success ]')
    expect(t).toContain('cp "$RUNNER_TEMP/master-CLAUDE.md" CLAUDE.md')
  })
  it('vercel-deploy: 배포 열쇠는 단계별로만 — 빌드 단계·잡 전체 env에는 없음, checkout은 토큰을 남기지 않음(claude/ 브랜치 코드가 빌드에서 열쇠를 못 읽음)', () => {
    const v = readFileSync(join(DIR, 'vercel-deploy.yml'), 'utf8')
    const jobEnv = v.slice(v.indexOf('    env:'), v.indexOf('    steps:'))
    expect(jobEnv).not.toContain('VERCEL_TOKEN')
    const build = v.slice(v.indexOf('      - name: 빌드'), v.indexOf('      - name: 배포'))
    expect(build).toContain('vercel@latest build'); expect(build).not.toContain('VERCEL_TOKEN')
    expect(v).toMatch(/actions\/checkout@v4\n\s+with:\n\s+persist-credentials: false/)
  })
  it('승인 게이트가 검증을 부르는 워크플로 권한(actions: write)을 가짐', () => expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/actions: write/))
})
