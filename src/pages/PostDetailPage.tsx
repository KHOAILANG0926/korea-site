import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AuthorTag, timeAgo } from '../components/Cards';
import NeedProfile from '../components/NeedProfile';
import { Empty } from '../components/Section';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { topicLabel } from '../lib/topics';

export default function PostDetailPage() {
  const { id = '' } = useParams();
  const post = useStore(() => store.getPost(id), [id]);
  const comments = useStore(() => store.listComments(id), [id]);
  const profile = useStore(store.getProfile);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  if (post === undefined) return <div className="page"><Empty text="Đang tải…" /></div>;
  if (!post) return <div className="page"><Empty text="Không tìm thấy bài viết." /></div>;

  return (
    <div className="page">
      <article className="section">
        <span className="tag">{topicLabel(post.topic)}</span>
        <h1>{post.title}</h1>
        <div className="meta"><AuthorTag name={post.authorNickname} visa={post.authorVisa} region={post.authorRegion} /><span>{timeAgo(post.createdAt)}</span></div>
        <p className="body">{post.body}</p>
      </article>
      <section className="section">
        <h2>{comments?.length ?? post.commentCount} trả lời</h2>
        {(comments ?? []).map((c) => (
          <div key={c.id} className="comment">
            <div className="meta"><AuthorTag name={c.authorNickname} visa={c.authorVisa} /><span>{timeAgo(c.createdAt)}</span></div>
            <p className="body">{c.body}</p>
          </div>
        ))}
        {profile ? (
          <form className="form" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; store.addComment(id, text.trim()).then(() => setText('')).catch(() => setErr('Không gửi được. Thử lại.')); }}>
            <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Viết trả lời…" />
            {err && <span className="error">{err}</span>}
            <button className="btn" type="submit" disabled={!text.trim()}>Gửi</button>
          </form>
        ) : <NeedProfile />}
      </section>
    </div>
  );
}
