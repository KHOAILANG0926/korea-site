import '@fontsource-variable/inter/wght.css' // PC 글꼴: 한글 윈도우 기본 글꼴에 베트남어 글자(ệ·ứ·ờ)가 없어 섞여 보이던 것을 막는다(OFL)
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
