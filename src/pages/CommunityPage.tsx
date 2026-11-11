import { Link, useSearchParams } from 'react-router-dom';
import { Empty } from '../components/Section';
import { PostCard } from '../components/Cards';
import { store } from '../lib/store';
import { useStore } from '../lib/useStore';
import { TOPICS } from '../lib/topics';

export default function CommunityPage() {
  const [params, setParams] = useSearchParams();
  const topic = params.get('chu-de') ?? '';
  const posts = useStore(() => store.listPosts(topic || undefined), [topic]);
  return (
    <div className="page">
      <div className="page-head"><h1>Cộng đồng</h1><Link to="/cong-dong/viet" className="btn small">Viết bài</Link></div>
      <div className="chips">
        <button type="button" className={!topic ? 'on' : ''} onClick={() => setParams({})}>Tất cả</button>
        {TOPICS.map((t) => (
          <button key={t.code} type="button" className={topic === t.code ? 'on' : ''} onClick={() => setParams({ 'chu-de': t.code })}>{t.label}</button>
        ))}
      </div>
      {posts === undefined ? <Empty text="Đang tải…" /> : posts.length ? <div className="list">{posts.map((p) => <PostCard key={p.id} post={p} />)}</div> : <Empty text="Chưa có bài viết." />}
    </div>
  );
}
