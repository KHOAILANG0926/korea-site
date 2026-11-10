import { Link } from 'react-router-dom';
import { CompanyCard, PostCard } from '../components/Cards';
import { Empty, Section } from '../components/Section';
import VisaPicker from '../components/VisaPicker';
import { canJobSearch } from '../lib/visa';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { useVisa } from '../lib/useVisa';

const SHORTCUTS = [
  { to: '/cong-dong', label: 'Cộng đồng' },
  { to: '/cong-ty', label: 'Công ty' },
  { to: '/viec-lam', label: 'Việc làm' },
  { to: '/cong-dong?chu-de=visa', label: 'Visa' },
  { to: '/toi', label: 'Tôi' },
];

export default function HomePage() {
  const [visa, setVisa] = useVisa();
  const posts = useStore(() => store.listPosts().slice(0, 5));
  const companies = useStore(() => store.listCompanies().slice(0, 3));
  return (
    <div className="page">
      <Link to="/cong-ty" className="search">Tìm công ty, việc làm, câu hỏi…</Link>
      <VisaPicker value={visa} onChange={setVisa} />

      <div className="banner">
        <strong>Làm việc ở Hàn Quốc</strong>
        <span>Lương cao hơn nhiều lần — tìm hiểu con đường đúng luật</span>
      </div>

      <div className="shortcuts">
        {SHORTCUTS.map((s) => <Link key={s.label} to={s.to}>{s.label}</Link>)}
      </div>

      <div className="home-grid">
        <Section title="Cộng đồng" more="/cong-dong">
          {posts.length ? <div className="list">{posts.map((p) => <PostCard key={p.id} post={p} />)}</div>
            : <Empty text="Chưa có bài viết. Hãy là người đầu tiên chia sẻ!" />}
        </Section>

        <Section title="Công ty được nói nhiều" more="/cong-ty">
          {companies.length ? <div className="list">{companies.map((c) => <CompanyCard key={c.id} company={c} />)}</div>
            : <Empty text="Chưa có đánh giá công ty." />}
        </Section>

        {canJobSearch(visa) ? (
          <Section title="Việc hợp visa của bạn" more="/viec-lam">
            <Empty text="Chưa có việc làm phù hợp." />
          </Section>
        ) : (
          <Section title="Muốn đổi công ty?" more="/cong-dong?chu-de=doi-cong-ty">
            <p className="note">Visa E-9 đổi nơi làm việc qua Trung tâm việc làm (고용센터). Xem kinh nghiệm của mọi người và đánh giá công ty trước khi quyết định.</p>
          </Section>
        )}
      </div>
    </div>
  );
}
