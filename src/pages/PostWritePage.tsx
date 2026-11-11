import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import NeedProfile from '../components/NeedProfile';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { TOPICS } from '../lib/topics';
import type { Topic } from '../lib/types';

export default function PostWritePage() {
  const profile = useStore(store.getProfile);
  const nav = useNavigate();
  const [topic, setTopic] = useState<Topic>('hoi-dap');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState('');
  if (profile === undefined) return <div className="page"><p className="note">Đang tải…</p></div>;
  if (!profile) return <div className="page"><h1>Viết bài</h1><NeedProfile /></div>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) { setErr('Tiêu đề cần ít nhất 4 ký tự.'); return; }
    if (body.trim().length < 4) { setErr('Nội dung cần ít nhất 4 ký tự.'); return; }
    try {
      const id = await store.addPost({ topic, title: title.trim(), body: body.trim() });
      nav(`/cong-dong/${id}`, { replace: true });
    } catch { setErr('Không đăng được. Thử lại.'); }
  };

  return (
    <div className="page">
      <h1>Viết bài</h1>
      <form className="form section" onSubmit={submit}>
        <label>Chủ đề
          <select value={topic} onChange={(e) => setTopic(e.target.value as Topic)}>
            {TOPICS.map((t) => <option key={t.code} value={t.code}>{t.label}</option>)}
          </select>
        </label>
        <label>Tiêu đề<input value={title} onChange={(e) => { setTitle(e.target.value); setErr(''); }} maxLength={100} /></label>
        <label>Nội dung<textarea rows={8} value={body} onChange={(e) => { setBody(e.target.value); setErr(''); }} /></label>
        {err && <span className="error">{err}</span>}
        <button className="btn" type="submit">Đăng</button>
      </form>
    </div>
  );
}
