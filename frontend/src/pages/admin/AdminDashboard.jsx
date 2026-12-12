import { useSearchParams } from 'react-router-dom';
import UsersTab from './UsersTab';
import RestaurantsTab from './RestaurantsTab';
import AuditTab from './AuditTab';

const TABS = [
  { id: 'users', label: 'Users', Component: UsersTab },
  { id: 'restaurants', label: 'Restaurants', Component: RestaurantsTab },
  { id: 'audit', label: 'Audit log', Component: AuditTab },
];

// System administration (US-14, US-16)
export default function AdminDashboard() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.id === params.get('tab')) || TABS[0];
  const { Component } = tab;

  return (
    <div className="stack">
      <h1>Administration</h1>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={`tab ${t.id === tab.id ? 'active' : ''}`} onClick={() => setParams({ tab: t.id })}>{t.label}</button>
        ))}
      </div>
      <Component />
    </div>
  );
}