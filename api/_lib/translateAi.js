// 번역 AI 호출 한 곳(#65 05 — 모델 교체용 공통 입구). 모델 이름으로 공급자를 고른다: 'gpt-'·'o' 계열 = OpenAI, 그 밖 = Anthropic(Claude).
// 모델은 서버 환경변수 TRANSLATE_MODEL로 바꾼다(코드 수정 없이 교체). 열쇠: ANTHROPIC_API_KEY / OPENAI_API_KEY(서버 전용).
// 돌려주는 값: { text, inputTokens, outputTokens, ms } — 호출량·토큰·비용 집계(translation_usage_daily)에 쓴다. 실패하면 text = null.

// 100만 토큰당 미국 달러(입력, 출력). 표에 없는 모델은 TRANSLATE_PRICE_IN / TRANSLATE_PRICE_OUT 환경변수(없으면 0 — 비용 미확인으로 집계).
export const PRICES = {
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-sonnet-5-5': [2, 10],
  'claude-opus-5-5': [4, 20],
}

export const providerOf = (model) => (/^(gpt-|o\d)/.test(model) ? 'openai' : 'anthropic')

export function costUsd(model, inputTokens, outputTokens, env = process.env) {
  const [pin, pout] = PRICES[model] ?? [Number(env.TRANSLATE_PRICE_IN) || 0, Number(env.TRANSLATE_PRICE_OUT) || 0]
  return (inputTokens * pin + outputTokens * pout) / 1e6
}

// 월 예산(ai_budget_reserve)에 미리 잡을 최대 비용(micro-USD) — 공고·메신저 번역 공통.
// 입력 토큰은 글자 수보다 많지 않다고 보고(+지시문 여유 300), 출력은 공통 입구의 최대치(MAX_OUT)로. 가격을 모르는 모델은 비싼 값($5/$25)으로 잡는다.
export const MAX_OUT = 4000
// maxOut: 호출이 쓰는 출력 상한(기본 MAX_OUT — 번역). 짧은 답만 받는 호출(검색 조건 등)은 작게 잡아 예산을 덜 묶는다.
export function reserveMicro(input, model, env = process.env, maxOut = MAX_OUT) {
  const inTok = String(input).length + 300
  const usd = costUsd(model, 1, 1, env) > 0 ? costUsd(model, inTok, maxOut, env) : (inTok * 5 + maxOut * 25) / 1e6
  return Math.ceil(usd * 1e6)
}

/** AI가 번역하지 않고 원문 언어를 그대로 돌려준 답인지(대표 2026-12-24: 베트남어 화면에 한국어가 '번역'으로 저장돼 계속 보임). 회사 이름·주소처럼 일부만 한글인 번역은 정상. */
export function untranslated(src, out, to) {
  const count = (s, re) => (String(s ?? '').match(re) ?? []).length
  const ko = count(out, /[가-힣]/g); const letters = ko + count(out, /[A-Za-z\u00C0-\u1EF9]/g)
  if (to === 'ko') return ko === 0 && String(out).trim() === String(src).trim() && (letters >= 20 || /[ăâđêôơư\u1ea0-\u1ef9]/i.test(String(out)))
  return ko >= 4 && ko > letters * 0.5
}

/** 저장된 번역 찾기·번역 신청(claim_text_translation). 저장된 것이 번역되지 않은 글이면 없는 것으로 보고 둘째 칸에 다시 번역한다(저장된 줄은 지우거나 바꾸지 않음). 돌려주는 h = 저장·신청 풀기에 쓸 칸. */
export async function claimText(claim, hash, text, to) {
  let h = hash(text); let c = await claim(h)
  if (c?.status === 'done' && untranslated(text, c.body, to)) { h = hash(`again\n${text}`); c = await claim(h) }
  return { h, c: c?.status === 'done' && untranslated(text, c.body, to) ? null : c }
}

const num = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : 0)

export async function callTranslateAi({ model, system, prompt, timeoutMs, maxTokens = MAX_OUT, env = process.env }) {
  const started = Date.now()
  const done = (text, i = 0, o = 0) => ({ text: typeof text === 'string' && text.trim() ? text.trim() : null, inputTokens: num(i), outputTokens: num(o), ms: Date.now() - started })
  const provider = providerOf(model)
  const key = provider === 'openai' ? env.OPENAI_API_KEY : env.ANTHROPIC_API_KEY
  if (!key) return done(null)
  try {
    if (provider === 'openai') {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', signal: AbortSignal.timeout(timeoutMs),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, max_completion_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }),
      })
      const j = r.ok ? await r.json() : null
      return done(j?.choices?.[0]?.message?.content, j?.usage?.prompt_tokens, j?.usage?.completion_tokens)
    }
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: AbortSignal.timeout(timeoutMs),
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      // 번역은 짧은 일: 생각 깊이(effort)를 낮춰 응답 시간·출력 토큰을 줄인다. max_tokens는 생각+번역을 합친 상한.
      body: JSON.stringify({ model, max_tokens: maxTokens, output_config: { effort: env.TRANSLATE_EFFORT || 'low' }, system, messages: [{ role: 'user', content: prompt }] }),
    })
    const j = r.ok ? await r.json() : null
    const u = j?.usage ?? {}
    return done(j?.content?.find?.((c) => c.type === 'text')?.text, (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), u.output_tokens)
  } catch { return done(null) }
}
