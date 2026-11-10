import { Link } from 'react-router-dom';

// 가입 전 글쓰기·댓글·후기를 누르면 보여 주는 안내 (모든 쓰기 화면 공통)
export default function NeedProfile() {
  return (
    <div className="section">
      <p className="note">Bạn cần tạo hồ sơ (biệt danh, visa) trước khi viết.</p>
      <Link to="/toi" className="btn">Tạo hồ sơ</Link>
    </div>
  );
}
