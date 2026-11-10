import { Empty } from '../components/Section';

export default function CompaniesPage() {
  return (
    <div className="page">
      <h1>Công ty</h1>
      <input className="search" placeholder="Tìm tên công ty, khu vực…" aria-label="Tìm công ty" />
      <p className="note">Đánh giá do người đang/đã làm viết: lương, tăng ca, ký túc xá, số người Việt.</p>
      <Empty text="Chưa có đánh giá công ty." />
    </div>
  );
}
