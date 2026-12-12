import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading } from '../../components/ui';
import SettingsTab from './SettingsTab';
import HoursTab from './HoursTab';
import TablesTab from './TablesTab';
import ReportsTab from './ReportsTab';
import StaffTab from './StaffTab';

const TABS = [
  { id: 'reports', label: 'Reports', Component: ReportsTab },
  { id: 'settings', label: 'Booking rules', Component: SettingsTab },
  { id: 'hours', label: 'Opening hours', Component: HoursTab },
  { id: 'tables', label: 'Tables', Component: TablesTab },
  { id: 'staff', label: 'Staff', Component: StaffTab },
];

// Branch management for managers (and admin) — FR-10, FR-12, US-11, US-12, US-13
export default function ManagerDashboard() {
  const [params, setParams] = useSearchParams();
  const [branches, setBranches] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/staff/branches').then((d) => setBranches(d.data)).catch((err) => setError(err.message));
  }, []);

  const branchId = Number(params.get('branch')) || branches?.[0]?.id;
  const tab = TABS.find((t) => t.id === params.get('tab')) || TABS[0];

  function set(changes) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    setParams(next, { replace: true });
  }

  if (error) return <Alert>{error}</Alert>;
  if (!branches) return <Loading />;
  if (branches.length === 0) return <Alert type="info">You are not assigned to any branch yet.</Alert>;

  const branch = branches.find((b) => b.id === branchId);
  const { Component } = tab;

  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1 style={{ marginBottom: 4 }}>Manage branch</h1>
          {branch && <div className="muted">{branch.restaurant.name} — {branch.name}</div>}
        </div>
        {branches.length > 1 && (
          <select style={{ width: 'auto' }} value={branchId} onChange={(e) => set({ branch: e.target.value })} aria-label="Branch">
            {branches.map((b) => <option key={b.id} value={b.id}>{b.restaurant.name} — {b.name}</option>)}
          </select>
        )}
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${t.id === tab.id ? 'active' : ''}`} onClick={() => set({ tab: t.id })}>{t.label}</button>
        ))}
      </div>

      {/* key forces a fresh tab when the branch changes */}
      <Component key={`${tab.id}-${branchId}`} branchId={branchId} />
    </div>
  );
}