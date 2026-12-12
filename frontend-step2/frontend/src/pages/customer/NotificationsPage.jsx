import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Alert, Loading } from '../../components/ui';
import { prettyDateTime } from '../../utils/format';

// In-app notifications (FR-13, US-15)
export default function NotificationsPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/notifications').then(setData).catch((err) => setError(err.message));
  }, []);

  useEffect(load, [load]);

  async function markRead(id) {
    await api(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => {});
    window.dispatchEvent(new Event('notifications:changed'));
    load();
  }

  async function markAll() {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('notifications:changed'));
    load();
  }

  return (
    <div className="stack" style={{ maxWidth: 700 }}>
      <div className="spread">
        <h1 style={{ margin: 0 }}>Notifications</h1>
        {data?.unread > 0 && <button className="btn btn-secondary btn-sm" onClick={markAll}>Mark all as read</button>}
      </div>
      <Alert>{error}</Alert>
      {!data && !error && <Loading />}
      {data?.data.length === 0 && <div className="card muted">No notifications yet.</div>}
      {data?.data.map((n) => (
        <div key={n.id} className="card" style={{ borderLeft: n.isRead ? undefined : '4px solid var(--primary)' }}>
          <div className="spread">
            <b>{n.title}</b>
            <span className="muted small">{prettyDateTime(n.createdAt)}</span>
          </div>
          <p style={{ margin: '6px 0' }}>{n.message}</p>
          <div className="row small">
            {n.reference && user?.role === 'customer' && <Link to={`/my/reservations/${n.reference}`}>View booking</Link>}
            {!n.isRead && <button className="link-btn small" onClick={() => markRead(n.id)}>Mark as read</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
