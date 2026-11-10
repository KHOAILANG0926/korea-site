import { Link } from 'react-router-dom';
import { Empty, Section } from '../components/Section';
import VisaPicker from '../components/VisaPicker';
import { canJobSearch } from '../lib/visa';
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
  return (
    <div className="page">
      <input className="search" placeholder="Tìm công ty, việc làm, câu hỏi…" aria-label="Tìm kiếm" />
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
          <Empty text="Chưa có bài viết. Hãy là người đầu tiên chia sẻ!" />
        </Section>

        <Section title="Công ty được nói nhiều" more="/cong-ty">
          <Empty text="Chưa có đánh giá công ty." />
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
