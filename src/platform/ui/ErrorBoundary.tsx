import { Component, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { retryFailedLoads } from './lazyRetry'

function Fallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n()
  return <div className="card" role="alert" data-testid="service-error"><p>{t('err.service')}</p><button onClick={onRetry}>{t('err.retry')}</button></div>
}
// 서비스마다 하나씩 씌워서 한 서비스의 오류가 다른 서비스 화면을 막지 않게 한다.
// resetKey(현재 주소)가 바뀌면 오류 상태를 풀어, 오류 난 서비스에서 다른 서비스로 이동해도 오류 화면이 남지 않게 한다.
export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidUpdate(prev: { resetKey?: string }) { if (this.state.failed && prev.resetKey !== this.props.resetKey) { retryFailedLoads(); this.setState({ failed: false }) } }
  render() { return this.state.failed ? <Fallback onRetry={() => { retryFailedLoads(); this.setState({ failed: false }) }} /> : this.props.children }
}
