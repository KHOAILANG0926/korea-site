import { lazyRetry } from '../platform/ui/lazyRetry'
import { Route, Routes, useLocation } from 'react-router-dom'
import { BlocksProvider } from '../platform/blocks'
import Layout from '../platform/ui/Layout'
import ErrorBoundary from '../platform/ui/ErrorBoundary'
import { BLOCKS } from './registry'

const AuthPage = lazyRetry(() => import('../platform/auth/AuthPage'))
const ResetPage = lazyRetry(() => import('../platform/auth/ResetPage'))
const ZaloCallback = lazyRetry(() => import('../platform/auth/ZaloCallback'))
const AccountPage = lazyRetry(() => import('../platform/auth/AccountPage'))
const LegalPage = lazyRetry(() => import('../platform/legal/LegalPage'))
const WelcomePage = lazyRetry(() => import('../platform/auth/WelcomePage'))
const AdminPage = lazyRetry(() => import('../platform/admin/AdminPage'))

export default function App() {
  const { pathname } = useLocation()
  return (
    <BlocksProvider blocks={BLOCKS}>
      <Routes>
        <Route element={<Layout />}>
          {/* 서비스마다 오류 경계를 따로 씌워, 한 서비스의 오류가 다른 서비스를 막지 않게 한다. */}
          {BLOCKS.flatMap((b) => b.routes.map((r) => {
            const path = [b.path, r.path].filter(Boolean).join('/')
            return <Route key={`${b.id}/${r.path}`} index={path === ''} path={path === '' ? undefined : path} element={<ErrorBoundary resetKey={pathname}>{r.element}</ErrorBoundary>} />
          }))}
          <Route path="auth" element={<ErrorBoundary resetKey={pathname}><AuthPage /></ErrorBoundary>} />
          <Route path="auth/reset" element={<ErrorBoundary resetKey={pathname}><ResetPage /></ErrorBoundary>} />
          <Route path="zalo-callback" element={<ErrorBoundary resetKey={pathname}><ZaloCallback /></ErrorBoundary>} />
          <Route path="account" element={<ErrorBoundary resetKey={pathname}><AccountPage /></ErrorBoundary>} />
          <Route path="terms" element={<ErrorBoundary resetKey={pathname}><LegalPage kind="terms" /></ErrorBoundary>} />
          <Route path="privacy" element={<ErrorBoundary resetKey={pathname}><LegalPage kind="privacy" /></ErrorBoundary>} />
          <Route path="welcome" element={<ErrorBoundary resetKey={pathname}><WelcomePage /></ErrorBoundary>} />
          <Route path="admin" element={<ErrorBoundary resetKey={pathname}><AdminPage /></ErrorBoundary>} />
        </Route>
      </Routes>
    </BlocksProvider>
  )
}
