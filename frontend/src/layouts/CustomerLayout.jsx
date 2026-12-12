import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { CUSTOMER_NAV } from '../config/copy';
import Logo from '../components/Logo';

// Customer-facing shell: white top navigation on an ivory page (UI pages 2–7, 15)
export default function CustomerLayout() {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!user) return undefined;
    const load = () => api('/notifications').then((d) => setUnread(d.unread)).catch(() => {});
    load();
    const id = setInterval(load, 30000);
    window.addEventListener('notifications:changed', load);
    return () => { clearInterval(id); window.removeEventListener('notifications:changed', load); };
  }, [user]);

  // Staff, managers and admins see a link back to their workspace
  const links = user?.role === 'customer' ? CUSTOMER_NAV.customer
    : user ? [{ to: '/', label: 'Discover', end: true }, { to: user.role === 'admin' ? '/admin' : '/staff', label: 'My workspace' }]
    : CUSTOMER_NAV.guest;

  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Logo />
          <button className="btn btn-secondary btn-sm menu-btn" aria-expanded={open} aria-controls="topnav" onClick={() => setOpen(!open)}>
            Menu ▾
          </button>
          <nav id="topnav" className={`topnav ${open ? 'open' : ''}`} aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end}>
                {l.label}
                {l.badge === 'unread' && unread > 0 && <span className="nav-badge" aria-label={`${unread} unread`}>{unread}</span>}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="customer-main">
        <Outlet />
      </main>
    </>
  );
}