import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import CommunityPage from './pages/CommunityPage';
import CompaniesPage from './pages/CompaniesPage';
import JobsPage from './pages/JobsPage';
import MePage from './pages/MePage';
import PostWritePage from './pages/PostWritePage';
import PostDetailPage from './pages/PostDetailPage';
import CompanyDetailPage from './pages/CompanyDetailPage';
import ReviewWritePage from './pages/ReviewWritePage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="cong-dong" element={<CommunityPage />} />
        <Route path="cong-dong/viet" element={<PostWritePage />} />
        <Route path="cong-dong/:id" element={<PostDetailPage />} />
        <Route path="cong-ty" element={<CompaniesPage />} />
        <Route path="cong-ty/viet" element={<ReviewWritePage />} />
        <Route path="cong-ty/:id" element={<CompanyDetailPage />} />
        <Route path="viec-lam" element={<JobsPage />} />
        <Route path="toi" element={<MePage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}
