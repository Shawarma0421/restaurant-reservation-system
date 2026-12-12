import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { AUDIT_EVENT_LABEL, AUDIT_GROUPS, ROLE_LABEL, STATUS_LABEL, TIMEZONE_LABEL } from '../../config/copy';
import { clockTime, dayMonthYear } from '../../utils/format';
import { Alert, Button, Card, Empty, Loading } from '../../components/ui';
import RegistrationsCard from './RegistrationsCard';

const nice = (v) => (v == null ? 'New' : STATUS_LABEL[v] || ROLE_LABEL[v] || (typeof v === 'string' ? v.charAt(0).toUpperCase() + v.slice(1) : String(v)));

function recordOf(a) {
  const d = a.details || {};
  if (d.reference) return d.reference;
  const id = a.entity.id;
  if (a.entity.type === 'user') return `USR-${String(id).padStart(3, '0')}`;
  if (a.entity.type === 'restaurant') return `RES-${String(id).padStart(3, '0')}`;
  if (a.entity.type === 'branch') return `BR-${String(id).padStart(3, '0')}`;
  if (a.entity.type === 'table') return d.label ? `Table ${d.label}` : `TBL-${id}`;
  return id ? `${a.entity.type} #${id}` : '—';
}

function changeOf(a) {
  const d = a.details || {};
  if ('from' in d || 'to' in d) return `${nice(d.from)} → ${nice(d.to)}`;
  if (a.action === 'branch.hours_update') return `${d.periods} service periods`;
  if (a.action === 'branch.update' || a.action === 'restaurant.profile_update') return Object.keys(d).join(', ');
  if (a.action === 'table.create') return `${d.label} · ${d.capacity} seats`;
  if (a.action === 'table.update') return Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(', ');
  if (a.action === 'admin.user_create') return ROLE_LABEL[d.role] || '';
  if (a.action === 'auth.login_failed') return d.email || '';
  return '—';
}

// System administrator · Platform oversight and audit log (UI page 14, FR-14, US-16)
export default function AuditPage() {
  const [filters, setFilters] = useState({ action: '', day: '', page: 1 });
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null); setError('');
    api('/admin/audit', { query: { action: filters.action, from: filters.day, to: filters.day, page: filters.page, limit: 25 } })
      .then(setData).catch((e) => setError(e.message));
  }, [filters]);

  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Platform oversight</h1>
        <p className="lead">Review restaurant registrations and trace important changes.</p>
      </div>

      <RegistrationsCard compact />

      <Card title="Audit log" actions={
        <div className="row-center">
          <select className="select" style={{ width: 'auto', minHeight: 36 }} aria-label="Event type" value={filters.action}
            onChange={(e) => setFilters({ ...filters, action: e.target.value, page: 1 })}>
            {AUDIT_GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input className="input" style={{ width: 'auto', minHeight: 36 }} type="date" aria-label="Day" value={filters.day}
            onChange={(e) => setFilters({ ...filters, day: e.target.value, page: 1 })} />
          {(filters.action || filters.day) && <Button size="sm" variant="secondary" onClick={() => setFilters({ action: '', day: '', page: 1 })}>Clear</Button>}
        </div>
      }>
        {error && <Alert type="error">{error}</Alert>}
        {!data && !error && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Time ({TIMEZONE_LABEL})</th><th>Actor</th><th>Event</th><th>Record</th><th>Change</th></tr></thead>
                <tbody>
                  {data.data.map((a) => (
                    <tr key={a.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{clockTime(a.at)}{!filters.day && <div className="xsmall muted">{dayMonthYear(new Date(a.at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }))}</div>}</td>
                      <td>{a.actor ? (a.actor.role === 'admin' ? 'Platform admin' : a.actor.name) : <span className="muted">—</span>}</td>
                      <td>{AUDIT_EVENT_LABEL[a.action] || a.action}</td>
                      <td>{recordOf(a)}</td>
                      <td>{changeOf(a)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.data.length === 0 && <Empty>No events match these filters.</Empty>}
            </div>
            {data.pagination.totalPages > 1 && (
              <div className="row-center" style={{ justifyContent: 'center', marginTop: 12 }}>
                <Button size="sm" variant="secondary" disabled={filters.page <= 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Newer</Button>
                <span className="small">Page {filters.page} of {data.pagination.totalPages}</span>
                <Button size="sm" variant="secondary" disabled={filters.page >= data.pagination.totalPages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Older</Button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}