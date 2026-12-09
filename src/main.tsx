import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App'
import { RepoProvider, createRepo } from './platform/data/provider'
import { I18nProvider } from './platform/i18n'
import './platform/theme/theme.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode><I18nProvider><RepoProvider repo={createRepo()}><BrowserRouter><App /></BrowserRouter></RepoProvider></I18nProvider></StrictMode>,
)
