// 비밀키 최소 범위 회귀 시험: 이전 지적(변수 전체 복호화 조회·GITHUB_ENV 전달)이 다시 들어오지 않게 워크플로 실제 내용을 검사한다.
import { describe, expect, it } from 'vitest'
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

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
    // 최상위 env는 모든 잡(브랜치 코드가 도는 build 포함)에 그대로 상속된다 — 그래서 최상위 env에는 공개 상수만 둘 수 있다.
    it('최상위 env 상속: 공개 상수만(식·비밀값 없음), build는 상속받은 VERCEL_CLI를 쓰고 잡 env에도 식은 prepare 출력만', () => {
      const top = v.slice(v.indexOf('\nenv:\n') + 1, v.indexOf('\njobs:'))
      const keys = [...top.matchAll(/^ {2}([A-Z_]+):\s*(.*)$/gm)].map((m) => [m[1], m[2]] as const)
      expect(keys.map(([k]) => k)).toEqual(expect.arrayContaining(['VERCEL_CLI', 'VERCEL_ORG_ID', 'PROJECT_NAME']))
      for (const [k, val] of keys) { expect(val, k).not.toContain('${{'); expect(k, k).not.toMatch(/TOKEN|SECRET|KEY|PASSWORD/) }
      const b = job('build'); const benv = b.slice(b.indexOf('    env:'), b.indexOf('    steps:'))
      expect(b).toContain('"$VERCEL_CLI" build'); expect(benv).not.toContain('VERCEL_CLI')
      for (const m of benv.matchAll(/\$\{\{([^}]*)\}\}/g)) expect(m[1].trim()).toMatch(/^needs\.prepare\.outputs\.[a-z_]+$/)
    })
    // 단계의 run 본문을 꺼내 실제로 실행한다(문자열 포함 여부가 아니라 동작 확인).
    const runOf = (jobName: string, stepName: string) => {
      const j = job(jobName); const s = j.indexOf(`- name: ${stepName}`); expect(s, stepName).toBeGreaterThan(0)
      const lines = j.slice(s).split('\n'); const r = lines.findIndex((l) => /^\s+run: \|$/.test(l)); const ind = lines[r].search(/\S/)
      const body: string[] = []
      for (const l of lines.slice(r + 1)) { if (l.trim() && l.search(/\S/) <= ind) break; body.push(l.slice(ind + 2)) }
      return body.join('\n')
    }
    const sh = (script: string, cwd: string) => spawnSync('bash', ['-c', script], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH ?? '' } })
    describe('deploy 결과물 검증(tar) 실제 실행', () => {
      const script = runOf('deploy', '빌드 결과물 검증')
      const make = (build: (root: string) => void, tarArgs: string[]) => {
        const d = mkdtempSync(join(tmpdir(), 'vd-')); const src = join(d, 'src'); mkdirSync(join(src, 'output', 'static'), { recursive: true })
        build(src); mkdirSync(join(d, 'run', 'incoming'), { recursive: true })
        const t = spawnSync('tar', ['-C', src, '-cf', join(d, 'run', 'incoming', 'output.tar'), ...tarArgs], { encoding: 'utf8' }); expect(t.status, t.stderr).toBe(0)
        return { dir: join(d, 'run'), res: sh(script, join(d, 'run')), done: () => rmSync(d, { recursive: true, force: true }) }
      }
      const good = (root: string) => { writeFileSync(join(root, 'output', 'config.json'), '{}'); writeFileSync(join(root, 'output', 'static', 'index.html'), '<div id="root"></div>') }
      it('정상 결과물은 통과하고 site/.vercel/output 아래로만 풀림', () => {
        const c = make(good, ['output'])
        try { expect(c.res.status, c.res.stdout + c.res.stderr).toBe(0); expect(c.res.stdout).toContain('결과물 검증 통과: 2개 파일'); expect(existsSync(join(c.dir, 'site/.vercel/output/static/index.html'))).toBe(true) } finally { c.done() }
      })
      it('심볼릭 링크가 있으면 거절', () => {
        const c = make((r) => { good(r); symlinkSync('/etc/passwd', join(r, 'output', 'static', 'p')) }, ['output'])
        try { expect(c.res.status).not.toBe(0); expect(c.res.stdout).toContain('링크·특수 파일'); expect(existsSync(join(c.dir, 'site'))).toBe(false) } finally { c.done() }
      })
      it('하드 링크가 있으면 거절', () => {
        const c = make((r) => { good(r); linkSync(join(r, 'output', 'config.json'), join(r, 'output', 'static', 'h')) }, ['output'])
        try { expect(c.res.status).not.toBe(0); expect(c.res.stdout).toContain('링크·특수 파일') } finally { c.done() }
      })
      it('output 밖 경로(다른 최상위 폴더 · ../ · 절대 경로)는 거절하고 풀지 않음', () => {
        const cases: [(r: string) => void, string[]][] = [
          [(r) => { good(r); mkdirSync(join(r, 'other')); writeFileSync(join(r, 'other', 'x'), 'x') }, ['output', 'other']],
          [good, ['-P', '--transform', 's,^output/static/index.html,output/../evil,', 'output']],
          [good, ['-P', '--transform', 's,^output/static/index.html,/tmp/evil,', 'output']],
        ]
        for (const [b, args] of cases) {
          const c = make(b, args)
          try { expect(c.res.status, args.join(' ')).not.toBe(0); expect(c.res.stdout).toContain('output 밖 경로'); expect(existsSync(join(c.dir, 'site'))).toBe(false) } finally { c.done() }
        }
      })
      it('output/config.json 이 없으면 거절', () => {
        const c = make((r) => writeFileSync(join(r, 'output', 'static', 'index.html'), 'x'), ['output'])
        try { expect(c.res.status).not.toBe(0); expect(c.res.stdout).toContain('config.json 없음') } finally { c.done() }
      })
    })
    // Preview 변수 최소화 검토: prepare는 vercel pull로 받은 값 중 공개 값(VITE_)만 남겨 build로 넘긴다 — 미리보기·운영 공통(조건 없음).
    it('build로 넘기는 변수 파일에는 VITE_ 값만 남음(미리보기·운영 모두, 업로드 전)', () => {
      const p = job('prepare'); const f = p.indexOf('- name: 빌드에 넘길 값은 공개 값(VITE_)만'); const up = p.indexOf('actions/upload-artifact')
      expect(f).toBeGreaterThan(0); expect(up).toBeGreaterThan(f); expect(p.slice(f, up)).not.toMatch(/\n\s+if:/); expect(p.slice(up)).toContain('path: work/.vercel')
      const base = runOf('prepare', '빌드에 넘길 값은 공개 값(VITE_)만')
      for (const kind of ['preview', 'production']) {
        const d = mkdtempSync(join(tmpdir(), 'vp-'))
        try {
          mkdirSync(join(d, 'work', '.vercel'), { recursive: true }); const file = join(d, 'work', '.vercel', `.env.${kind}.local`)
          writeFileSync(file, '# created by vercel\nVITE_SUPABASE_URL="https://x.supabase.co"\nANTHROPIC_API_KEY="fake"\nSUPABASE_SERVICE_ROLE_KEY="fake"\nVERCEL_OIDC_TOKEN="fake"\nVITE_SUPABASE_ANON_KEY="pub"\n')
          const r = sh(base.replace(/\$\{\{ steps\.kind\.outputs\.env \}\}/g, kind), d); expect(r.status, r.stderr).toBe(0)
          expect(readFileSync(file, 'utf8').trim().split('\n').map((l) => l.split('=')[0])).toEqual(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'])
        } finally { rmSync(d, { recursive: true, force: true }) }
      }
    })
  })
  it('Sensitive 변수(Vercel이 값을 안 돌려줌) 안내: ingest-setup은 owner_id 입력 경로, claude-task는 GitHub Secrets 안내', () => {
    const i = readFileSync(join(DIR, 'ingest-setup.yml'), 'utf8')
    expect(i).toContain('owner_id'); expect(i).toContain('[SENSITIVE]'); expect(i).toMatch(/\[0-9a-fA-F\]\{8\}-/)
    expect(t).toContain('Sensitive 변수는 Vercel이 값을 돌려주지 않습니다')
  })
  it('승인 게이트가 검증을 부르는 워크플로 권한(actions: write)을 가짐', () => expect(readFileSync(join(DIR, 'approval-gate.yml'), 'utf8')).toMatch(/actions: write/))
})
