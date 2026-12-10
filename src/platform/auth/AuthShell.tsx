import type { ReactNode } from 'react'

/** 로그인·가입·재설정·프로필 완성·계정 관리가 모두 쓰는 같은 틀(한 디자인 체계). */
export default function AuthShell({ title, sub, logo = true, wide = false, children }: { title?: string; sub?: string; logo?: boolean; wide?: boolean; children: ReactNode }) {
  return (
    <section className="auth">
      <div className={`card auth-card${wide ? ' auth-card--wide' : ''}`}>
        {(title || logo) && <div className="auth-head">{logo && <div className="auth-logo" aria-hidden>🌏</div>}{title && <h2>{title}</h2>}{sub && <p className="muted">{sub}</p>}</div>}
        {children}
      </div>
    </section>
  )
}
