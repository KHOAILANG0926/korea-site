import { Empty } from '../components/Section';
import VisaPicker from '../components/VisaPicker';
import { canJobSearch } from '../lib/visa';
import { jobFitsVisa, store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { useVisa } from '../lib/useVisa';

// 비자는 첫 화면·가입에서 한 번 고른 값을 그대로 쓴다. 여기서는 바꾸기만 작게.
export default function JobsPage() {
  const [visa, setVisa] = useVisa();
  const all = useStore(() => store.listJobs(100));
  const jobs = all?.filter((j) => jobFitsVisa(j, visa));
  return (
    <div className="page">
      <h1>Việc làm</h1>
      <VisaPicker value={visa} onChange={setVisa} />
      {!canJobSearch(visa) ? (
        <p className="note">Visa E-9 / E-8 được nhà nước phân công nơi làm việc, nên trang này không giới thiệu việc. Bạn có thể xem đánh giá công ty và kinh nghiệm đổi công ty trong Cộng đồng.</p>
      ) : jobs === undefined ? <Empty text="Đang tải…" /> : jobs.length ? (
        <div className="list">
          {jobs.map((j) => (
            <div key={j.id} className="post-card">
              <strong>{j.title}</strong>
              <div className="meta"><span>{j.companyName}{j.region ? ` · ${j.region}` : ''}</span><span>{j.pay}</span></div>
              {(j.visaText || j.koreanLevel) && <div className="facts">{[j.visaText && `Visa: ${j.visaText}`, j.koreanLevel && `Tiếng Hàn: ${j.koreanLevel}`].filter(Boolean).join(' · ')}</div>}
            </div>
          ))}
        </div>
      ) : <Empty text="Chưa có việc làm phù hợp với visa của bạn." />}
    </div>
  );
}
