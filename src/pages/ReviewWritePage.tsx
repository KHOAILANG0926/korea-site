import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import NeedProfile from '../components/NeedProfile';
import { KR_REGIONS } from '../lib/regions';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';

export default function ReviewWritePage() {
  const profile = useStore(store.getProfile);
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [name, setName] = useState(params.get('ten') ?? '');
  const [region, setRegion] = useState(params.get('kv') ?? profile?.region ?? 'Gyeonggi');
  const [industry, setIndustry] = useState('');
  const [pay, setPay] = useState('');
  const [overtime, setOvertime] = useState<'' | 'it' | 'vua' | 'nhieu'>('');
  const [dorm, setDorm] = useState<'' | 'yes' | 'no'>('');
  const [viet, setViet] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState('');
  if (profile === undefined) return <div className="page"><p className="note">Đang tải…</p></div>;
  if (!profile) return <div className="page"><h1>Viết đánh giá</h1><NeedProfile /></div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) { setErr('Nhập tên công ty.'); return; }
    const num = (s: string) => (s.trim() === '' || Number.isNaN(Number(s)) ? null : Number(s));
    let cid: string;
    try {
      cid = await store.addReview(
      { name: name.trim(), region, industry: industry.trim() },
      { monthlyPayManwon: num(pay), overtime: overtime || null, dorm: dorm === '' ? null : dorm === 'yes', vietnameseCount: num(viet), body: body.trim() },
      );
    } catch { setErr('Không đăng được. Thử lại.'); return; }
    nav(`/cong-ty/${cid}`, { replace: true });
  };

  return (
    <div className="page">
      <h1>Viết đánh giá công ty</h1>
      <form className="form section" onSubmit={submit}>
        <label>Tên công ty<input value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} /></label>
        <label>Khu vực<select value={region} onChange={(e) => setRegion(e.target.value)}>{KR_REGIONS.map((r) => <option key={r}>{r}</option>)}</select></label>
        <label>Ngành (vd: nhựa, điện tử, nông nghiệp)<input value={industry} onChange={(e) => setIndustry(e.target.value)} /></label>
        <label>Lương tháng (vạn won, vd: 250)<input inputMode="numeric" value={pay} onChange={(e) => setPay(e.target.value.replace(/[^0-9]/g, ''))} /></label>
        <label>Tăng ca
          <select value={overtime} onChange={(e) => setOvertime(e.target.value as typeof overtime)}>
            <option value="">—</option><option value="it">Ít</option><option value="vua">Vừa</option><option value="nhieu">Nhiều</option>
          </select>
        </label>
        <label>Ký túc xá
          <select value={dorm} onChange={(e) => setDorm(e.target.value as typeof dorm)}>
            <option value="">—</option><option value="yes">Có</option><option value="no">Không</option>
          </select>
        </label>
        <label>Số người Việt đang làm<input inputMode="numeric" value={viet} onChange={(e) => setViet(e.target.value.replace(/[^0-9]/g, ''))} /></label>
        <label>Chia sẻ thêm<textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        {err && <span className="error">{err}</span>}
        <button className="btn" type="submit">Đăng đánh giá</button>
      </form>
    </div>
  );
}
