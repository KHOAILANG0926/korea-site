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
  it('실행 이름이 게이트가 찾는 이름과 같음 — 따옴표로 감싸 YAML 주석(" #")으로 잘리지 않음', () => {
    expect(t).toContain("format('독립 검증 PR #{0}', inputs.review_pr)")
    const line = t.split('\n').find((l) => l.startsWith('run-name:'))!
    expect(line.startsWith('run-name: "${{')).toBe(true); expect(line).toMatch(/\}\}"\s/)
  })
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
  describe('vercel-deploy 격리: 브랜치 코드가 실행되는 잡과 배포 열쇠 잡이 분리', () => {
    const v = readFileSync(join(DIR, 'vercel-deploy.yml'), 'utf8')
    const job = (name: string) => { const i = v.indexOf(`\n  ${name}:`); const rest = v.slice(i + 1); const m = rest.slice(1).search(/\n  [a-z-]+:\n/); return m < 0 ? rest : rest.slice(0, m + 1) }
    it('build 잡(브랜치 코드 실행): 비밀값·열쇠 참조 없음, 읽기 권한만', () => {
      const b = job('build'); expect(b).toContain('actions/checkout'); expect(b).not.toMatch(/secrets\.|VERCEL_TOKEN|--token/); expect(b).toContain('contents: read'); expect(b).not.toMatch(/write/)
    })
    it('열쇠를 쓰는 잡(prepare·deploy): 저장소를 체크아웃·설치·빌드하지 않음, 열쇠는 단계별로만(잡 env 아님)', () => {
      for (const n of ['prepare', 'deploy']) {
        const j = job(n); expect(j).not.toMatch(/uses: actions\/checkout|npm (ci|install)|CLI" build/); expect(j).toContain('VERCEL_TOKEN')
        expect(j.slice(0, j.indexOf('    steps:'))).not.toContain('VERCEL_TOKEN')
      }
    })
    it('prepare는 build로 공개 값(VITE_)만 넘기고, deploy는 결과물을 검증(링크·바깥 경로·크기)한 뒤 푼다', () => {
      expect(job('prepare')).toContain("grep -E '^VITE_'")
      const d = job('deploy'); expect(d).toContain('링크·특수 파일'); expect(d).toContain('output 밖 경로'); expect(d).toContain('419430400'); expect(d).toContain('--no-same-owner')
    })
    it('vercel CLI 버전 고정(@latest 금지), 쓰기 토큰은 master 전용 pickup 잡에만', () => {
      expect(v).not.toContain('vercel@latest'); expect(v).toMatch(/VERCEL_CLI: vercel@\d+\.\d+\.\d+/)
      expect(v.slice(0, v.indexOf('\njobs:'))).not.toMatch(/write/)
      const pk = job('pickup'); expect(pk).toContain("github.ref_name == 'master'"); expect(pk).toContain('issues: write')
      for (const n of ['prepare', 'build', 'deploy']) expect(job(n)).not.toMatch(/issues: write|actions: write|GITHUB_TOKEN/)
    })
    it('필수 검사 이름 deploy 유지, 순서 prepare → build → deploy → pickup', () => {
      expect(job('deploy')).toContain('needs: [prepare, build]'); expect(job('build')).toContain('needs: prepare'); expect(job('pickup')).toContain('needs: deploy')
    })
  })
  it('Sensitive 변수(Vercel이 값을 안 돌려줌) 안내: ingest-setup은 owner_id 입력 경로, claude-task는 GitHub Secrets 안내', () => {
    const i = readFileSync(join(DIR, 'ingest-setup.yml'), 'utf8')
    expect(i).toContain('owner_id'); expect(i).toContain('[SENSITIVE]'); expect(i).toMatch(/\[0-9a-fA-F\]\{8\}-/)
    expect(t).toContain('Sensitive 변수는 Vercel이 값을 돌려주지 않습니다')
  })
  it('승인 게이트가 검증을 부르는 워크플로 권한(actions: write)을 가짐', () => expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/actions: write/))
})
