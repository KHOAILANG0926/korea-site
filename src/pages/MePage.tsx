import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { VISAS, type VisaCode } from '../lib/visa';
import { KR_REGIONS } from '../lib/regions';

const NATIONALITIES = [
  { code: 'VN', label: 'Việt Nam' }, { code: 'PH', label: 'Philippines' }, { code: 'ID', label: 'Indonesia' },
  { code: 'TH', label: 'Thái Lan' }, { code: 'KH', label: 'Campuchia' }, { code: 'NP', label: 'Nepal' },
  { code: 'UZ', label: 'Uzbekistan' }, { code: 'MN', label: 'Mông Cổ' }, { code: 'OT', label: 'Khác' },
];

// ① 로그인(Việc gần Bạn 계정 그대로) → ② 커뮤니티 프로필(닉네임·성별·국적·비자·지역). 성별·국적은 나중에 못 바꿈.
export default function MePage() {
  const userId = useStore(store.getUserId);
  const profile = useStore(store.getProfile, [userId]);
  if (userId === undefined || (userId && profile === undefined)) return <div className="page"><p className="note">Đang tải…</p></div>;
  if (!userId) return <LoginForm />;
  return <ProfileForm key={profile?.id ?? 'new'} />;
}

function LoginForm() {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      if (mode === 'login') await store.login(email.trim(), password);
      else {
        const r = await store.signup(email.trim(), password);
        if (r.needConfirm) setMsg('Đã gửi email xác nhận. Mở email rồi đăng nhập lại.');
      }
    } catch {
      setMsg(mode === 'login' ? 'Email hoặc mật khẩu không đúng.' : 'Không đăng ký được (email đã dùng hoặc mật khẩu dưới 6 ký tự).');
    }
    setBusy(false);
  };
  return (
    <div className="page">
      <h1>{mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}</h1>
      <p className="note">Dùng chung tài khoản Việc gần Bạn.</p>
      <form className="form section" onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Mật khẩu<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required /></label>
        {msg && <span className="error">{msg}</span>}
        <button className="btn" type="submit" disabled={busy}>{mode === 'login' ? 'Đăng nhập' : 'Đăng ký'}</button>
        <button type="button" className="link-btn" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMsg(''); }}>
          {mode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
        </button>
      </form>
    </div>
  );
}

function ProfileForm() {
  const profile = useStore(store.getProfile);
  const tempVisa = useStore(store.getVisa);
  const nav = useNavigate();
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<'nam' | 'nu'>('nam');
  const [nationality, setNationality] = useState('VN');
  const [visa, setVisa] = useState<VisaCode>('NONE');
  const [region, setRegion] = useState('Gyeonggi');
  const [err, setErr] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || profile === undefined || tempVisa === undefined) return;
    if (profile) { setNickname(profile.nickname); setGender(profile.gender); setNationality(profile.nationality); setVisa(profile.visa); setRegion(profile.region); }
    else setVisa(tempVisa);
    setReady(true);
  }, [profile, tempVisa, ready]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nickname.trim().length < 2) { setErr('Biệt danh cần ít nhất 2 ký tự.'); return; }
    try {
      await store.saveProfile({ nickname: nickname.trim(), gender, nationality, visa, region });
      nav('/');
    } catch (x) {
      setErr((x as Error).message === 'nickname-taken' ? 'Biệt danh này đã có người dùng.' : 'Không lưu được. Thử lại.');
    }
  };

  return (
    <div className="page">
      <h1>Tôi</h1>
      {!profile && <p className="note">Tạo hồ sơ cộng đồng để viết bài và đánh giá. Không cần tên thật.</p>}
      <form className="form section" onSubmit={submit}>
        <label>Biệt danh{profile ? ' (không đổi được)' : ''}<input value={nickname} disabled={!!profile} onChange={(e) => { setNickname(e.target.value); setErr(''); }} maxLength={20} /></label>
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
        {err && <span className="error">{err}</span>}
        <button className="btn" type="submit">{profile ? 'Lưu' : 'Tạo hồ sơ'}</button>
        <button type="button" className="link-btn" onClick={() => { void store.logout(); }}>Đăng xuất</button>
      </form>
    </div>
  );
}
