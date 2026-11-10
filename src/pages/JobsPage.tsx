import { Empty } from '../components/Section';
import VisaPicker from '../components/VisaPicker';
import { canJobSearch } from '../lib/visa';
import { useVisa } from '../lib/useVisa';

const FILTERS = ['Khu vực', 'Ngành nghề', 'Hình thức', 'Tiếng Hàn'];

export default function JobsPage() {
  const [visa, setVisa] = useVisa();
  return (
    <div className="page">
      <h1>Việc làm</h1>
      <VisaPicker value={visa} onChange={setVisa} />
      {canJobSearch(visa) ? (
        <>
          <div className="chips">{FILTERS.map((f) => <button key={f} type="button">{f} ▾</button>)}</div>
          <Empty text="Chưa có việc làm phù hợp với visa của bạn." />
        </>
      ) : (
        <p className="note">Visa E-9 / E-8 được nhà nước phân công nơi làm việc, nên trang này không giới thiệu việc. Bạn có thể xem đánh giá công ty và kinh nghiệm đổi công ty trong Cộng đồng.</p>
      )}
    </div>
  );
}
