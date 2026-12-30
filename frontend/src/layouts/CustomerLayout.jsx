import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { APP_NAME, CUSTOMER_NAV } from '../config/copy';
import { THEMES, applyTheme, getTheme } from '../utils/theme';
import Logo from '../components/Logo';
import { Glyph } from '../components/Icon';

// Customer-facing shell (Tableful design): top bar, page, footer with colour themes, bottom tab bar
export default function CustomerLayout() {
  const { user } = useAuth();
  const [unread, setUnread] = useState(0);
  const [theme, setTheme] = useState(getTheme);
  const { pathname } = useLocation();
  const onAuthPage = ['/login', '/register', '/forgot-password', '/reset-password'].includes(pathname);

  useEffect(() => {
    if (!user) return undefined;
    const load = () => api('/notifications').then((d) => setUnread(d.unread)).catch(() => {});
    load();
    const id = setInterval(load, 30000);
    window.addEventListener('notifications:changed', load);
    return () => { clearInterval(id); window.removeEventListener('notifications:changed', load); };
  }, [user]);

  const pickTheme = (id) => { applyTheme(id); setTheme(id); };

  // Start each page at the top, like a normal website, instead of keeping the last page's scroll
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  // Staff, managers and admins see a link back to their workspace
  const links = user?.role === 'customer' ? CUSTOMER_NAV.customer
    : user ? [
      { to: '/', label: 'Discover', icon: 'home', end: true },
      { to: '/cuisines', label: 'Cuisines', icon: 'plate' },
      { to: user.role === 'admin' ? '/admin' : '/staff', label: 'Workspace', icon: 'briefcase' },
      { to: '/profile', label: 'Account', icon: 'user' },
    ]
    : CUSTOMER_NAV.guest;

  return (
    <div className="tf-shell">
      <a href="#main" className="sr-only">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <Logo />
          {/* Desktop menu; phones use the tab bar at the bottom instead */}
          <nav className="topnav" aria-label="Main">
            {/* Sign in has its own yellow button on the right */}
            {links.filter((l) => l.to !== '/login').map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end}>
                {l.label}
                {l.badge === 'unread' && unread > 0 && <span className="nav-badge" aria-label={`${unread} unread`}>{unread}</span>}
              </NavLink>
            ))}
          </nav>
          <div className="topbar-actions">
            {user ? (
              <>
                <Link to="/notifications" className="icon-btn" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}>
                  <Glyph name="bell" size={20} />
                  {unread > 0 && <span className="icon-badge">{unread}</span>}
                </Link>
                <Link to={user.role === 'customer' ? '/my/reservations' : '/profile'} className="icon-btn icon-btn-sun" aria-label={user.role === 'customer' ? 'My reservations' : 'Account'}>
                  <Glyph name={user.role === 'customer' ? 'calendar' : 'user'} size={20} />
                </Link>
              </>
            ) : !onAuthPage && (
              <Link to="/login" className="btn btn-sun btn-sm">Sign in</Link>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="customer-main">
        <Outlet />
      </main>

      <footer className="tf-footer">
        <div className="tf-footer-inner">
          <h2 className="tf-footer-title">{APP_NAME}</h2>
          <p>Reserve a table at restaurants across town. A student prototype for BCSE2013 Software Project Management: the restaurants, bookings and accounts are sample data, and no real restaurant receives your booking.</p>
          <nav className="tf-footer-links" aria-label="More">
            <Link to="/cuisines">Cuisines</Link>
            <Link to="/credits">Photo credits</Link>
          </nav>
          <h3 className="tf-footer-sub">Change the colours</h3>
          <div className="theme-row" role="radiogroup" aria-label="Colour theme">
            {THEMES.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={theme === t.id}
                className={`theme-btn ${theme === t.id ? 'active' : ''}`} onClick={() => pickTheme(t.id)}>
                <span className="theme-dot" style={{ background: `linear-gradient(90deg, ${t.a} 50%, ${t.b} 50%)` }} aria-hidden="true" />
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </footer>

      <nav className="tabbar" aria-label="Main (phone)">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className="tabbar-link">
            <span className="tabbar-icon">
              <Glyph name={l.icon} size={22} />
              {l.badge === 'unread' && unread > 0 && <span className="icon-badge">{unread}</span>}
            </span>
            {l.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
