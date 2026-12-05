import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useT } from '../i18n';
import { installSpatialNav } from '../utils/spatialNav';

const NAV = [
  { to: '/', key: 'board', icon: '⌂' },
  { to: '/discover', key: 'discover', icon: '◎' },
  { to: '/search', key: 'search', icon: '⌕' },
  { to: '/library', key: 'library', icon: '▤' },
  { to: '/addons', key: 'addons', icon: '⧉' },
  { to: '/account', key: 'account', icon: '◉' },
  { to: '/settings', key: 'settings', icon: '⚙' },
] as const;

export default function Layout() {
  const t = useT();
  const navigate = useNavigate();
  useEffect(() => installSpatialNav(() => navigate(-1)), [navigate]);
  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">
          <img src="./icon.svg" alt="WatchHub" />
          <span>WatchHub</span>
        </div>
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className="nav-item">
            <span className="nav-icon" aria-hidden>
              {n.icon}
            </span>
            <span className="nav-label">{t(n.key)}</span>
          </NavLink>
        ))}
      </nav>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
