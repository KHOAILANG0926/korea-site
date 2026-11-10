import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Section({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {more && <Link to={more}>Xem hết</Link>}
      </div>
      {children}
    </section>
  );
}

// 아직 데이터가 없을 때 보여 주는 칸. 가짜 글은 넣지 않는다.
export function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}
