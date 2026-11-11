import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CompanyCard } from '../components/Cards';
import { Empty } from '../components/Section';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';

export default function CompaniesPage() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const companies = useStore(() => store.listCompanies(q), [q]);
  return (
    <div className="page">
      <div className="page-head"><h1>Công ty</h1><Link to="/cong-ty/viet" className="btn small">Viết đánh giá</Link></div>
      <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên công ty, khu vực…" aria-label="Tìm công ty" />
      <p className="note">Đánh giá do người đang/đã làm viết: lương, tăng ca, ký túc xá, số người Việt.</p>
      {companies === undefined ? <Empty text="Đang tải…" /> : companies.length ? <div className="list">{companies.map((c) => <CompanyCard key={c.id} company={c} />)}</div> : <Empty text="Chưa có đánh giá công ty." />}
    </div>
  );
}
