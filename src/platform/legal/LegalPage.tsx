import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import AuthShell from '../auth/AuthShell'
import { LEGAL } from './content'

/** 이용약관·개인정보 처리방침(공개 화면, 로그인 불필요). 지금은 초안이며 화면에 그렇게 표시한다. */
export default function LegalPage({ kind }: { kind: 'terms' | 'privacy' }) {
  const { t, language } = useI18n(); const doc = LEGAL[kind][language]
  return (
    <AuthShell title={doc.title} logo={false} wide>
      <div className="legal" data-testid={`legal-${kind}`}>
        <p className="legal-draft">{t('legal.draft')}</p>
        {doc.secs.map((s) => <section key={s.h}><h3>{s.h}</h3><p>{s.p}</p></section>)}
        <p><Link to="/auth">← {t('legal.back')}</Link></p>
      </div>
    </AuthShell>
  )
}
