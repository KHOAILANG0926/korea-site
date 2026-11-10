import VisaPicker from '../components/VisaPicker';
import { useVisa } from '../lib/useVisa';

export default function MePage() {
  const [visa, setVisa] = useVisa();
  return (
    <div className="page">
      <h1>Tôi</h1>
      <p className="note">Đăng nhập bằng tài khoản Việc gần Bạn (sắp có).</p>
      <VisaPicker value={visa} onChange={setVisa} />
    </div>
  );
}
