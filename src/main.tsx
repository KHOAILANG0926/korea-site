import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import { RepoProvider, createRepo } from './platform/data/provider'
import { I18nProvider } from './platform/i18n'
import './platform/theme/theme.css'

const root = createRoot(document.getElementById('root')!)
// Isolated preview: no production data provider, auth, presence, or messenger.
if (window.location.pathname === '/plaza-demo') {
  void import('./blocks/plaza/demo/PlazaDemo').then(({ default: PlazaDemo }) => root.render(<PlazaDemo />)).catch(() => root.render(<p>3D demo could not load.</p>))
} else root.render(
  <StrictMode><I18nProvider><RepoProvider repo={createRepo()}><BrowserRouter><App /></BrowserRouter></RepoProvider></I18nProvider></StrictMode>,
)
