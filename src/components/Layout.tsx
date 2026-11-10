import { NavLink, Outlet } from 'react-router-dom';
import { NAV_ITEMS } from '../lib/nav';

export default function Layout() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <NavLink to="/" className="logo">Việc gần Bạn <span>· Hàn Quốc</span></NavLink>
          <nav className="topnav" aria-label="Menu">
            {NAV_ITEMS.map((n) => (
              <NavLink key={n.path} to={n.path} end={n.path === '/'}>{n.label}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
      <nav className="bottomnav" aria-label="Menu">
        {NAV_ITEMS.map((n) => (
          <NavLink key={n.path} to={n.path} end={n.path === '/'}>{n.label}</NavLink>
        ))}
      </nav>
      <NavLink to="/cong-dong/viet" className="write-btn">Viết</NavLink>
    </div>
  );
}
