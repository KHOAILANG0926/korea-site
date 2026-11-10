import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { VISAS, type VisaCode } from '../lib/visa';
import { KR_REGIONS } from '../lib/regions';

const NATIONALITIES = [
  { code: 'VN', label: 'Việt Nam' }, { code: 'PH', label: 'Philippines' }, { code: 'ID', label: 'Indonesia' },
  { code: 'TH', label: 'Thái Lan' }, { code: 'KH', label: 'Campuchia' }, { code: 'NP', label: 'Nepal' },
  { code: 'UZ', label: 'Uzbekistan' }, { code: 'MN', label: 'Mông Cổ' }, { code: 'OTHER', label: 'Khác' },
];

// 가입(modu K 순서 참고): 닉네임·성별 → 국적·비자 → 지역. 성별·국적은 나중에 못 바꿈.
export default function MePage() {
  const profile = useStore(store.getProfile);
  const nav = useNavigate();
  const [nickname, setNickname] = useState(profile?.nickname ?? '');
  const [gender, setGender] = useState<'nam' | 'nu'>(profile?.gender ?? 'nam');
  const [nationality, setNationality] = useState(profile?.nationality ?? 'VN');
  const [visa, setVisa] = useState<VisaCode>(profile?.visa ?? store.getVisa());
  const [region, setRegion] = useState(profile?.region ?? 'Gyeonggi');
  const [err, setErr] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nickname.trim().length < 2) { setErr('Biệt danh cần ít nhất 2 ký tự.'); return; }
    store.saveProfile({ nickname: nickname.trim(), gender, nationality, visa, region });
    nav('/');
  };

  return (
    <div className="page">
      <h1>Tôi</h1>
      <p className="note">Bản thử: hồ sơ chỉ lưu trên máy này. Sắp tới sẽ đăng nhập bằng tài khoản Việc gần Bạn.</p>
      <form className="form section" onSubmit={submit}>
        <label>Biệt danh<input value={nickname} onChange={(e) => { setNickname(e.target.value); setErr(''); }} maxLength={20} /></label>
        {err && <span className="error">{err}</span>}
        <label>Giới tính{profile ? ' (không đổi được)' : ''}
          <select value={gender} disabled={!!profile} onChange={(e) => setGender(e.target.value as 'nam' | 'nu')}>
            <option value="nam">Nam</option><option value="nu">Nữ</option>
          </select>
        </label>
        <label>Quốc tịch{profile ? ' (không đổi được)' : ''}
          <select value={nationality} disabled={!!profile} onChange={(e) => setNationality(e.target.value)}>
            {NATIONALITIES.map((n) => <option key={n.code} value={n.code}>{n.label}</option>)}
          </select>
        </label>
        <label>Visa
          <select value={visa} onChange={(e) => setVisa(e.target.value as VisaCode)}>
            {VISAS.map((v) => <option key={v.code} value={v.code}>{v.label}</option>)}
          </select>
        </label>
        <label>Khu vực đang sống
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            {KR_REGIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <button className="btn" type="submit">{profile ? 'Lưu' : 'Tạo hồ sơ'}</button>
      </form>
    </div>
  );
}
