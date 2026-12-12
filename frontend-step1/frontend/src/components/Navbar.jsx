import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

const LINKS = {
  guest: [{ to: '/', label: 'Restaurants' }],
  customer: [
    { to: '/', label: 'Restaurants' },
    { to: '/my/reservations', label: 'My Reservations' },
  ],
  staff: [{ to: '/staff', label: 'Bookings' }],
  manager: [
    { to: '/staff', label: 'Bookings' },
    { to: '/manager', label: 'Manage Branch' },
  ],
  admin: [
    { to: '/admin', label: 'Administration' },
    { to: '/staff', label: 'Bookings' },
    { to: '/manager', label: 'Branches' },
  ],
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const [unread, setUnread] = useState(0);

  // Check for new notifications every 30 seconds while signed in
  useEffect(() => {
    if (!user) return undefined;
    const load = () => api('/notifications').then((d) => setUnread(d.unread)).catch(() => {});
    load();
    const id = setInterval(load, 30000);
    window.addEventListener('notifications:changed', load);
    return () => { clearInterval(id); window.removeEventListener('notifications:changed', load); };
  }, [user]);

  const links = LINKS[user?.role || 'guest'];

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="brand">🍽 TableTime</Link>
        <nav className="nav-links">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>{l.label}</NavLink>
          ))}
        </nav>
        <div className="nav-user">
          {user ? (
            <>
              <Link to="/notifications" className="bell" aria-label={`Notifications (${unread} unread)`}>
                🔔{unread > 0 && <span className="bell-count">{unread}</span>}
              </Link>
              <Link to="/profile">{user.fullName}</Link>
              <span className="muted">({user.role})</span>
              <button className="btn btn-secondary btn-sm" onClick={() => logout()}>Sign out</button>
            </>
          ) : (
            <>
              <Link to="/login">Sign in</Link>
              <Link to="/register" className="btn btn-sm">Create account</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
