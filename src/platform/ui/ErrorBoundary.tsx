import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n'

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n()
  return <div className="card" role="alert" data-testid="service-error"><p>{t('err.service')}</p><button onClick={onRetry}>{t('err.retry')}</button></div>
}
// 서비스마다 하나씩 씌워서 한 서비스의 오류가 다른 서비스 화면을 막지 않게 한다.
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Fallback onRetry={() => this.setState({ failed: false })} /> : this.props.children }
}
