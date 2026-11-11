import { Link, useParams } from 'react-router-dom';
import { timeAgo } from '../components/Cards';
import { Empty } from '../components/Section';
import { OT_LABEL, summarize } from '../lib/companyStats';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';

export default function CompanyDetailPage() {
  const { id = '' } = useParams();
  const company = useStore(() => store.getCompany(id), [id]);
  if (company === undefined) return <div className="page"><Empty text="Đang tải…" /></div>;
  if (!company) return <div className="page"><Empty text="Không tìm thấy công ty." /></div>;
  const reviews = company.reviews;
  const s = summarize(reviews);
  return (
    <div className="page">
      <section className="section">
        <h1>{company.name}</h1>
        <div className="meta"><span>{company.region}{company.industry ? ` · ${company.industry}` : ''}</span><span>{s.count} đánh giá</span></div>
        <div className="facts">{[s.pay, s.overtime, s.dorm, s.viet].filter(Boolean).join(' · ') || 'Chưa đủ thông tin'}</div>
      </section>
      <div className="page-head"><h2>Đánh giá</h2><Link to={`/cong-ty/viet?ten=${encodeURIComponent(company.name)}&kv=${encodeURIComponent(company.region)}`} className="btn small">Viết đánh giá</Link></div>
      {reviews.map((r) => (
        <div key={r.id} className="section">
          <div className="meta"><span><b>{r.authorVisa === 'NONE' ? 'Chưa visa' : r.authorVisa}</b></span><span>{timeAgo(r.createdAt)}</span></div>
          <div className="facts">
            {[r.monthlyPayManwon != null ? `Lương ${r.monthlyPayManwon} vạn won` : null, r.overtime ? OT_LABEL[r.overtime] : null,
              r.dorm == null ? null : r.dorm ? 'Có ký túc xá' : 'Không ký túc xá', r.vietnameseCount != null ? `${r.vietnameseCount} người Việt` : null]
              .filter(Boolean).join(' · ')}
          </div>
          {r.body && <p className="body">{r.body}</p>}
        </div>
      ))}
    </div>
  );
}
