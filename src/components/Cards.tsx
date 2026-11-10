import { Link } from 'react-router-dom';
import { store } from '../lib/store';
import { summarize } from '../lib/companyStats';
import { topicLabel } from '../lib/topics';
import type { Company, Post } from '../lib/types';

export function timeAgo(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'vừa xong';
  if (m < 60) return `${m} phút trước`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} giờ trước`;
  return `${Math.floor(h / 24)} ngày trước`;
}

// 글쓴이 비자·지역 표시는 이 부품 한 곳에서 (목록·글보기·댓글 공통)
export function AuthorTag({ name, visa, region }: { name: string; visa: string; region?: string }) {
  return (
    <span className="author">
      {name} · <b>{visa === 'NONE' ? 'Chưa visa' : visa}</b>{region ? ` · ${region}` : ''}
    </span>
  );
}

export function PostCard({ post }: { post: Post }) {
  return (
    <Link to={`/cong-dong/${post.id}`} className="post-card">
      <span className="tag">{topicLabel(post.topic)}</span>
      <strong>{post.title}</strong>
      <div className="meta">
        <AuthorTag name={post.authorNickname} visa={post.authorVisa} region={post.authorRegion} />
        <span>{store.commentCount(post.id)} trả lời · {timeAgo(post.createdAt)}</span>
      </div>
    </Link>
  );
}

export function CompanyCard({ company }: { company: Company }) {
  const s = summarize(store.listReviews(company.id));
  const facts = [s.pay, s.overtime, s.dorm, s.viet].filter(Boolean);
  return (
    <Link to={`/cong-ty/${company.id}`} className="post-card">
      <strong>{company.name}</strong>
      <div className="meta"><span>{company.region}{company.industry ? ` · ${company.industry}` : ''}</span><span>{s.count} đánh giá</span></div>
      {facts.length > 0 && <div className="facts">{facts.join(' · ')}</div>}
    </Link>
  );
}
