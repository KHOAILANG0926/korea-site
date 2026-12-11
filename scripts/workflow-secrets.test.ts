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
