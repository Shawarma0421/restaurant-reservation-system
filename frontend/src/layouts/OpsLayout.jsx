import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { OPS_NAV, ROLE_LABEL } from '../config/copy';
import { initials } from '../utils/format';
import Logo from '../components/Logo';
import Icon from '../components/Icon';
import { Alert, Loading } from '../components/ui';

// Which branch the staff/manager/admin is working on, shared by every operational page
const ScopeContext = createContext(null);
export const useScope = () => useContext(ScopeContext);
const SCOPE_KEY = 'rr_branch';

// Operational shell: forest sidebar + scope bar (UI pages 8–14)
export default function OpsLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [branches, setBranches] = useState(null);
  const [error, setError] = useState('');
  const [branchId, setBranchIdState] = useState(() => { try { return Number(localStorage.getItem(SCOPE_KEY)) || null; } catch { return null; } });
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  useEffect(() => {
    api('/staff/branches').then((d) => setBranches(d.data)).catch((err) => setError(err.message));
  }, []);

  const setBranchId = (id) => {
    setBranchIdState(id);
    try { localStorage.setItem(SCOPE_KEY, String(id)); } catch { /* ignore */ }
  };

  const branch = useMemo(() => {
    if (!branches?.length) return null;
    return branches.find((b) => b.id === branchId) || branches[0];
  }, [branches, branchId]);

  const isPlatformPage = location.pathname.startsWith('/admin');
  const scopeLabel = branch ? `${branch.restaurant.name} · ${branch.name}` : '';

  return (
    <div className="ops">
      <aside className={`sidebar ${menuOpen ? 'open' : ''}`} aria-label="Workspace">
        <Logo to={user.role === 'admin' ? '/admin' : '/staff'} />
        <div className="sidebar-role">{ROLE_LABEL[user.role]}</div>
        <nav className="sidenav">
          {OPS_NAV[user.role].map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end}><Icon name={l.icon} />{l.label}</NavLink>
          ))}
        </nav>
        <button className="sidebar-signout" onClick={() => logout()}><Icon name="out" />Sign out</button>
      </aside>

      <div>
        <header className="ops-top">
          <div className="row-center">
            <button className="btn btn-secondary btn-sm ops-menu-btn" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>Menu ▾</button>
            <div className="scope">
              {isPlatformPage ? 'Platform administration'
                : branches?.length > 1 ? (
                  <select className="select" aria-label="Branch" value={branch?.id || ''} onChange={(e) => setBranchId(Number(e.target.value))}>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.restaurant.name} · {b.name}</option>)}
                  </select>
                ) : scopeLabel}
            </div>
          </div>
          <div className="row-center">
            <span className="badge-sample" title="Restaurants, bookings and accounts in this prototype are sample data">Sample data</span>
            <span className="avatar" title={`${user.fullName} · ${ROLE_LABEL[user.role]}`} aria-label={`${user.fullName}, ${ROLE_LABEL[user.role]}`}>{initials(user.fullName)}</span>
          </div>
        </header>

        <main id="main" className="ops-main">
          {error && <Alert type="error">{error}</Alert>}
          {!branches && !error && <Loading />}
          {branches && (
            <ScopeContext.Provider value={{ branches, branch, branchId: branch?.id, setBranchId, scopeLabel }}>
              {!branch && !isPlatformPage
                ? <Alert type="info" title="No branch assigned">Ask your manager or an administrator to add you to a branch.</Alert>
                : <Outlet />}
            </ScopeContext.Provider>
          )}
        </main>
      </div>
    </div>
  );
}