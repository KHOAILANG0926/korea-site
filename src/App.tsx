import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import CommunityPage from './pages/CommunityPage';
import CompaniesPage from './pages/CompaniesPage';
import JobsPage from './pages/JobsPage';
import MePage from './pages/MePage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="cong-dong" element={<CommunityPage />} />
        <Route path="cong-ty" element={<CompaniesPage />} />
        <Route path="viec-lam" element={<JobsPage />} />
        <Route path="toi" element={<MePage />} />
        <Route path="*" element={<HomePage />} />
      </Route>
    </Routes>
  );
}
