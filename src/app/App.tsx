import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { BlocksProvider } from '../platform/blocks'
import Layout from '../platform/ui/Layout'
import ErrorBoundary from '../platform/ui/ErrorBoundary'
import { BLOCKS } from './registry'

const AuthPage = lazy(() => import('../platform/auth/AuthPage'))
const AdminPage = lazy(() => import('../platform/admin/AdminPage'))

export default function App() {
  return (
    <BlocksProvider blocks={BLOCKS}>
      <Routes>
        <Route element={<Layout />}>
          {/* 서비스마다 오류 경계를 따로 씌워, 한 서비스의 오류가 다른 서비스를 막지 않게 한다. */}
          {BLOCKS.flatMap((b) => b.routes.map((r) => {
            const path = [b.path, r.path].filter(Boolean).join('/')
            return <Route key={`${b.id}/${r.path}`} index={path === ''} path={path === '' ? undefined : path} element={<ErrorBoundary>{r.element}</ErrorBoundary>} />
          }))}
          <Route path="auth" element={<AuthPage />} />
          <Route path="admin" element={<AdminPage />} />
        </Route>
      </Routes>
    </BlocksProvider>
  )
}
