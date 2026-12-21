import { useLayoutEffect, useRef } from 'react'

/** 메인 위쪽 줄: 칸이 서로 겹치거나 나라 이름이 잘릴 때만 간격 → 글자 순서로 줄인다(data-tight 1 → 2, 모양은 theme.css).
 *  겹치지 않으면 아무것도 바꾸지 않아 확정 디자인 그대로다. 나라·언어·화면 폭별 예외를 따로 두지 않고 실제 자리로 판단한다. min = 처음부터 쓸 단계. */
export function useFitBar(min: 0 | 2, deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bar = ref.current; if (!bar) return
    const fit = () => {
      const pill = bar.querySelector<HTMLElement>('.pill'); if (!pill) return
      pill.style.flexShrink = '0' // 재는 동안만: 나라 이름을 줄이지 않은 폭으로 본다
      for (let n: number = min; n <= 2; n++) {
        if (n) bar.dataset.tight = String(n); else delete bar.dataset.tight
        if ((bar.querySelector('.lang-pill')?.getBoundingClientRect().right ?? 0) <= (bar.querySelector('.hero-right')?.getBoundingClientRect().left ?? Infinity)) break
      }
      pill.style.flexShrink = ''
    }
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit); ro?.observe(bar)
    let off = false; void document.fonts?.ready.then(() => { if (!off) fit() }) // 글꼴이 늦게 오면 글자 폭이 달라진다
    return () => { off = true; ro?.disconnect() }
  }, [min, ...deps]) // eslint-disable-line react-hooks/exhaustive-deps
  return ref
}
