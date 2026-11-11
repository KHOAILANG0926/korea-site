import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BookOpen, Briefcase, Building2, FileCheck2, HelpCircle,
  Home, MapPin, Repeat, Route, Search, type LucideIcon,
} from 'lucide-react';
import { CompanyCard, timeAgo } from '../components/Cards';
import { KR_REGIONS } from '../lib/regions';
import { canJobSearch, VISAS, type VisaCode } from '../lib/visa';
import { jobFitsVisa, store } from '../lib/store';
import { topicLabel } from '../lib/topics';
import type { Topic } from '../lib/types';
import { useStore } from '../lib/useStore';
import { useVisa } from '../lib/useVisa';

// 틀은 Việc gần Bạn 한국 페이지(/viec-han-quoc 승인 시안) 그대로:
// 제목 → 처음 가는 사람 안내 → 검색+지역 → 원형 아이콘 6칸 → 일자리 → 커뮤니티.
// 빈 칸이던 "Sắp ra mắt" 커뮤니티 자리에 실제 글을 넣는다. 가짜 글은 만들지 않는다.

interface Tile { key: string; label: string; icon: LucideIcon; color: string; bg: string; to: string }

const TILES: Tile[] = [
  { key: 'job', label: 'Việc làm', icon: Briefcase, color: '#2563eb', bg: '#e0ecff', to: '/viec-lam' },
  { key: 'company', label: 'Đánh giá công ty', icon: Building2, color: '#ea580c', bg: '#ffe8d6', to: '/cong-ty' },
  { key: 'change', label: 'Đổi công ty', icon: Repeat, color: '#16a34a', bg: '#dcfce7', to: '/cong-dong?chu-de=doi-cong-ty' },
  { key: 'visa', label: 'Visa', icon: FileCheck2, color: '#7c3aed', bg: '#ede9fe', to: '/cong-dong?chu-de=visa' },
  { key: 'life', label: 'Cuộc sống', icon: Home, color: '#db2777', bg: '#ffe1ef', to: '/cong-dong?chu-de=cuoc-song' },
  { key: 'ask', label: 'Hỏi đáp', icon: HelpCircle, color: '#6b7280', bg: '#f3f4f6', to: '/cong-dong?chu-de=hoi-dap' },
];

// 커뮤니티 카드 위쪽 색은 주제마다 하나 (시안의 이미지 카드형)
const TOPIC_ART: Record<Topic, { bg: string; icon: LucideIcon; color: string }> = {
  'cong-viec': { bg: '#d3e6ff', icon: Briefcase, color: '#2563eb' },
  'doi-cong-ty': { bg: '#c9f7e6', icon: Repeat, color: '#0d9488' },
  visa: { bg: '#e6defc', icon: FileCheck2, color: '#7c3aed' },
  'cuoc-song': { bg: '#ffe4c2', icon: Home, color: '#ea580c' },
  'hoi-dap': { bg: '#eef0f3', icon: HelpCircle, color: '#64748b' },
};

export default function HomePage() {
  const navigate = useNavigate();
  const [visa, setVisa] = useVisa();
  const [checking, setChecking] = useState(false);
  const [q, setQ] = useState('');
  const posts = useStore(() => store.listPosts(undefined, 4)) ?? [];
  const companies = useStore(() => store.listCompanies('', 3)) ?? [];
  const allJobs = useStore(() => store.listJobs(30)) ?? [];
  const jobs = allJobs.filter((j) => jobFitsVisa(j, visa)).slice(0, 6);

  const goSearch = (term: string, region: string) => {
    // 회사 검색은 이름·지역을 한 칸에서 찾는다(store.listCompanies)
    const v = (region || term).trim();
    navigate(v ? `/cong-ty?q=${encodeURIComponent(v)}` : '/cong-ty');
  };
  const onSubmit = (e: FormEvent) => { e.preventDefault(); goSearch(q, ''); };

  const jobOk = canJobSearch(visa);

  return (
    <div className="kh-page">
      {/* A. 제목 */}
      <header className="kh-hero">
        <h1 className="kh-hero__title">Bạn muốn làm việc tại Hàn Quốc?</h1>
        <p className="kh-hero__lead">Việc làm, đánh giá công ty và đời sống tại Hàn Quốc — người Việt chia sẻ cho người Việt.</p>
      </header>

      {/* B. 처음 가는 사람 안내 — 버튼을 누르면 비자를 고르고, 비자에 맞는 길을 바로 보여 준다 */}
      <section className="kh-discovery">
        <div className="kh-discovery__top">
          <img src="/images/mascot-turtle-mint.webp" alt="" aria-hidden className="kh-discovery__mascot" />
          <div className="kh-discovery__copy">
            <p className="kh-discovery__eyebrow">Chưa từng làm việc tại Hàn Quốc?</p>
            <h2 className="kh-discovery__title">Với visa của tôi, tôi có thể làm gì ở Hàn Quốc?</h2>
            <p className="kh-discovery__lead">Chọn visa của bạn — chúng tôi chỉ cho bạn con đường phù hợp và đúng luật.</p>
            {!checking && visa === 'NONE' ? (
              <button type="button" className="kh-discovery__cta" onClick={() => setChecking(true)}>
                Kiểm tra theo visa →
              </button>
            ) : (
              <div className="kh-discovery__notice">
                <select
                  className="kh-visa-select"
                  value={visa}
                  onChange={(e) => setVisa(e.target.value as VisaCode)}
                  aria-label="Visa của bạn"
                >
                  {VISAS.map((v) => <option key={v.code} value={v.code}>{v.label}</option>)}
                </select>
                {visa === 'NONE' ? (
                  <p>Chưa sang Hàn Quốc? Xem kinh nghiệm của người đi trước và con đường chính thức trong mục Visa.</p>
                ) : jobOk ? (
                  <p>Visa {visa} có thể tự tìm việc. Xem việc làm phù hợp với visa của bạn.</p>
                ) : (
                  <p>Visa {visa} được nhà nước phân công nơi làm. Xem đánh giá công ty và kinh nghiệm đổi công ty.</p>
                )}
                <Link
                  to={visa === 'NONE' ? '/cong-dong?chu-de=visa' : jobOk ? '/viec-lam' : '/cong-ty'}
                  className="kh-discovery__notice-link"
                >
                  {visa === 'NONE' ? 'Xem thông tin visa' : jobOk ? 'Xem việc làm' : 'Xem đánh giá công ty'} <ArrowRight size={14} aria-hidden />
                </Link>
              </div>
            )}
          </div>
        </div>
        <div className="kh-discovery__benefits">
          <div className="kh-discovery__benefit"><Route size={20} aria-hidden /><span className="kh-discovery__benefit-label">Con đường phù hợp với visa</span></div>
          <div className="kh-discovery__benefit"><Building2 size={20} aria-hidden /><span className="kh-discovery__benefit-label">Đánh giá công ty thật</span></div>
          <div className="kh-discovery__benefit"><BookOpen size={20} aria-hidden /><span className="kh-discovery__benefit-label">Kinh nghiệm sống &amp; làm việc</span></div>
        </div>
      </section>

      {/* C. 검색 + 지역 */}
      <form className="kh-search" onSubmit={onSubmit} role="search">
        <label className="kh-search__field">
          <Search size={16} aria-hidden />
          <input
            className="kh-search__input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm công ty, việc làm..."
            aria-label="Tìm kiếm"
          />
        </label>
        <span className="kh-search__divider" aria-hidden />
        <label className="kh-search__region">
          <MapPin size={16} aria-hidden />
          <select defaultValue="" onChange={(e) => goSearch(q, e.target.value)} aria-label="Chọn khu vực">
            <option value="">Chọn khu vực</option>
            {KR_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <button type="submit" className="kh-search__submit">Tìm kiếm</button>
      </form>

      {/* D. 원형 아이콘 6칸 */}
      <nav className="kh-categories" aria-label="Khám phá">
        <div className="kh-categories__grid">
          {TILES.map((t) => {
            const Icon = t.icon;
            return (
              <Link key={t.key} to={t.to} className="kh-category">
                <span className="kh-category__icon" style={{ background: t.bg, color: t.color }}><Icon size={22} aria-hidden /></span>
                <span className="kh-category__label">{t.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* E. 커뮤니티 — 이 사이트의 핵심이라 일자리보다 위(Lee 2026-11-11). 시안의 이미지 카드형, 실제 글로 */}
      <section className="kh-community kh-community--top">
        <div className="kh-community__head">
          <div className="kh-community__head-left">
            <h2 className="kh-community__title">Cộng đồng người Việt tại Hàn Quốc</h2>
          </div>
          <Link to="/cong-dong" className="kh-jobs__more-link">Xem thêm <ArrowRight size={13} aria-hidden /></Link>
        </div>
        <p className="kh-community__lead">Chia sẻ chuyện công việc, công ty và đời sống cùng người Việt đang làm việc tại Hàn Quốc.</p>
        {posts.length === 0 ? (
          <div className="korea-empty">
            Chưa có bài viết. <Link to="/cong-dong/viet" className="kh-jobs__more-link">Viết bài đầu tiên</Link>
          </div>
        ) : (
          <div className="kh-community__grid">
            {posts.map((p) => {
              const art = TOPIC_ART[p.topic];
              const Icon = art.icon;
              return (
                <Link key={p.id} to={`/cong-dong/${p.id}`} className="kh-community-card">
                  <div className="kh-community-card__media kh-community-card__media--plain" style={{ background: art.bg, color: art.color }}>
                    <Icon size={34} aria-hidden />
                    <span className="kh-community-card__badge">{topicLabel(p.topic)}</span>
                  </div>
                  <div className="kh-community-card__body">
                    <p className="kh-community-card__caption">{p.title}</p>
                    <p className="kh-community-card__status">{p.commentCount} trả lời · {timeAgo(p.createdAt)}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* F. 일자리 — E-9·E-8이면 일자리 대신 회사 후기 */}
      {jobOk ? (
        <section className="kh-jobs">
          <div className="kh-jobs__head">
            <h2 className="kh-jobs__title">🔥 Việc làm mới tại Hàn Quốc</h2>
            {jobs.length > 0 && <Link to="/viec-lam" className="kh-jobs__more-link">Xem thêm <ArrowRight size={13} aria-hidden /></Link>}
          </div>
          {jobs.length === 0 ? (
            <div className="korea-empty">Hiện chưa có việc làm phù hợp để hiển thị.</div>
          ) : (
            <div className="kh-jobs-grid">
              {jobs.map((j) => (
                <div key={j.id} className="kh-job">
                  <strong>{j.title}</strong>
                  <span>{j.companyName} · {j.region}</span>
                  <span className="kh-job__pay">{j.pay}</span>
                  {j.visaText && <span className="kh-job__visa">Visa: {j.visaText}</span>}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="kh-jobs">
          <div className="kh-jobs__head">
            <h2 className="kh-jobs__title">🏭 Đánh giá công ty</h2>
            <Link to="/cong-ty" className="kh-jobs__more-link">Xem thêm <ArrowRight size={13} aria-hidden /></Link>
          </div>
          {companies.length === 0 ? (
            <div className="korea-empty">Chưa có đánh giá công ty. Hãy là người đầu tiên!</div>
          ) : (
            <div className="list">{companies.map((c) => <CompanyCard key={c.id} company={c} />)}</div>
          )}
        </section>
      )}

      {/* 일자리를 볼 수 있는 비자면 회사 후기는 아래에 한 번 더 */}
      {jobOk && companies.length > 0 && (
        <section className="kh-jobs kh-after">
          <div className="kh-jobs__head">
            <h2 className="kh-jobs__title">🏭 Đánh giá công ty</h2>
            <Link to="/cong-ty" className="kh-jobs__more-link">Xem thêm <ArrowRight size={13} aria-hidden /></Link>
          </div>
          <div className="list">{companies.map((c) => <CompanyCard key={c.id} company={c} />)}</div>
        </section>
      )}
    </div>
  );
}
