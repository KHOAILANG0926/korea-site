import { Empty } from '../components/Section';
import VisaPicker from '../components/VisaPicker';
import { canJobSearch } from '../lib/visa';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { useVisa } from '../lib/useVisa';

export default function JobsPage() {
  const [visa, setVisa] = useVisa();
  // 내 비자로 지원 가능한 공고만 (비자 미선택이면 전부)
  const jobs = useStore(() => store.listJobs().filter((j) => visa === 'NONE' || j.visas.includes(visa)), [visa]);
  return (
    <div className="page">
      <h1>Việc làm</h1>
      <VisaPicker value={visa} onChange={setVisa} />
      {canJobSearch(visa) ? (
        jobs.length ? (
          <div className="list">
            {jobs.map((j) => (
              <div key={j.id} className="post-card">
                <strong>{j.title}</strong>
                <div className="meta"><span>{j.companyName} · {j.region}</span><span>{j.pay}</span></div>
                <div className="facts">{j.visas.join(' · ')} · Tiếng Hàn: {j.koreanLevel}</div>
              </div>
            ))}
          </div>
        ) : <Empty text="Chưa có việc làm phù hợp với visa của bạn." />
      ) : (
        <p className="note">Visa E-9 / E-8 được nhà nước phân công nơi làm việc, nên trang này không giới thiệu việc. Bạn có thể xem đánh giá công ty và kinh nghiệm đổi công ty trong Cộng đồng.</p>
      )}
    </div>
  );
}
