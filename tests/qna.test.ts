import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { qnaText, topicPhoto } from '../src/blocks/qna/text'
import { createLocalRepo } from '../src/platform/data/localRepo'
import { QNA_TOPICS } from '../src/platform/data/types'

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
const setup = async () => { const r = createLocalRepo(mem()); const ids: string[] = []; for (const n of ['Lan', 'Minh', 'Hoa']) { await r.signUpEmail('', '', n); ids.push((await r.me())!.id) } return { r, as: (i: number) => r.localSwitch!(ids[i]) } }

describe('질문/답변(시험 모드 — DB 함수와 같은 규칙)', () => {
  it('질문 → 답변 → 도움·고르기 순서와 알림', async () => {
    const { r, as } = await setup(); await as(0); const q = await r.askQuestion({ topic: 'health', title: 'Đi bệnh viện một mình được không?', body: 'Tôi đau lưng' })
    expect((await r.questions()).rows[0]).toMatchObject({ lang: 'vi', answers: 0, lead: 'Tôi đau lưng' }); expect((await r.questions({ open: true })).total).toBe(1)
    await as(1); await r.answerQuestion(q, '첫 답'); await as(2); await r.answerQuestion(q, '둘째 답')
    await as(0); expect((await r.notices()).filter((n) => n.link === `/qna/${q}`)).toHaveLength(2)
    let d = (await r.question(q))!; await r.toggleHelpful(d.answers[1].id); d = (await r.question(q))!; expect(d.answers.map((a) => a.body)).toEqual(['둘째 답', '첫 답']); expect(d.answers[0]).toMatchObject({ helpful: 1, voted: true })
    await r.pickAnswer(d.answers[1].id); d = (await r.question(q))!; expect(d.answers[0].body).toBe('첫 답'); expect(d.bestId).toBe(d.answers[0].id); expect((await r.questions({ open: true })).total).toBe(0)
  })
  it('남이 고르거나 내리지 못하고, 자기 답에는 도움을 못 누른다', async () => {
    const { r, as } = await setup(); await as(0); const q = await r.askQuestion({ topic: 'work', title: '식당 알바 첫날', body: '' }); await as(1); await r.answerQuestion(q, '신분증을 가져가세요'); const a = (await r.question(q))!.answers[0].id
    await expect(r.pickAnswer(a)).rejects.toMatchObject({ code: 'self' }); await expect(r.toggleHelpful(a)).rejects.toMatchObject({ code: 'self' }); await expect(r.removeQna(q)).rejects.toMatchObject({ code: 'forbidden' })
    await as(2); await expect(r.pickAnswer(a)).rejects.toMatchObject({ code: 'forbidden' }); await as(0); await r.removeQna(q); expect(await r.question(q)).toBeNull(); expect((await r.questions()).total).toBe(0)
  })
  it('찾기·주제·쪽, 비회원은 읽기만', async () => {
    const { r, as } = await setup(); await as(0); for (let i = 0; i < 12; i++) await r.askQuestion({ topic: i % 2 ? 'home' : 'money', title: `질문 번호 ${i}`, body: '' })
    expect((await r.questions({ page: 2 })).rows).toHaveLength(2); expect((await r.questions({ topic: 'home' })).total).toBe(6); expect((await r.questions({ query: '번호 11' })).total).toBe(1)
    await r.signOut(); expect((await r.questions()).total).toBe(12); await expect(r.askQuestion({ topic: 'life', title: '비회원 질문', body: '' })).rejects.toMatchObject({ code: 'not_signed_in' })
  })
  it('주제마다 이름과 실제 사진이 있고, 같은 질문은 늘 같은 사진', () => {
    for (const t of QNA_TOPICS) { for (const l of ['ko', 'vi', 'en'] as const) expect(qnaText(l)(t)).toBeTruthy(); for (let i = 0; i < 20; i++) expect(existsSync(`public${topicPhoto(t, `q${i}`)}`), topicPhoto(t, `q${i}`)).toBe(true) }
    expect(topicPhoto('work', 'abc')).toBe(topicPhoto('work', 'abc'))
  })
})
