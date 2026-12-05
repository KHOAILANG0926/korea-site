import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import Layout from './ui/Layout'
import Home from './pages/Home'
import Auth from './pages/Auth'
import Search from './pages/Search'

// 서비스별로 화면 묶음을 따로 불러온다(독립 배포·장애 분리의 첫 단계).
const Jobs = lazy(() => import('./pages/Jobs'))
const Living = lazy(() => import('./pages/Living'))
const Finance = lazy(() => import('./pages/Finance'))
const PlazaHome = lazy(() => import('./pages/Plaza').then((m) => ({ default: m.PlazaHome })))
const People = lazy(() => import('./pages/Plaza').then((m) => ({ default: m.People })))
const Inbox = lazy(() => import('./pages/Chat').then((m) => ({ default: m.Inbox })))
const Conversation = lazy(() => import('./pages/Chat').then((m) => ({ default: m.Conversation })))
const Me = lazy(() => import('./pages/Me'))
const Favorites = lazy(() => import('./pages/Favorites'))
const Notices = lazy(() => import('./pages/Notices'))
const Post = lazy(() => import('./pages/Post'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="auth" element={<Auth />} />
        <Route path="search" element={<Search />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="living" element={<Living />} />
        <Route path="finance" element={<Finance />} />
        <Route path="plaza" element={<PlazaHome />} />
        <Route path="plaza/people" element={<People />} />
        <Route path="chat" element={<Inbox />} />
        <Route path="chat/:id" element={<Conversation />} />
        <Route path="me" element={<Me />} />
        <Route path="favorites" element={<Favorites />} />
        <Route path="notices" element={<Notices />} />
        <Route path="post" element={<Post />} />
      </Route>
    </Routes>
  )
}
