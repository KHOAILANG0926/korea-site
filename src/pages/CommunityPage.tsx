import { Empty } from '../components/Section';

const TOPICS = ['Tất cả', 'Công việc', 'Đổi công ty', 'Visa', 'Cuộc sống', 'Hỏi đáp'];

export default function CommunityPage() {
  return (
    <div className="page">
      <h1>Cộng đồng</h1>
      <div className="chips">{TOPICS.map((t) => <button key={t} type="button">{t}</button>)}</div>
      <Empty text="Chưa có bài viết." />
    </div>
  );
}
