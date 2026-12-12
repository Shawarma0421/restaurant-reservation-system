import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading, StatusBadge } from '../../components/ui';
import { prettyDate } from '../../utils/format';
import CancelDialog from './CancelDialog';

// Upcoming and past bookings (FR-07, US-07)
export default function MyReservationsPage() {
  const [scope, setScope] = useState('upcoming');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(null);
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    setList(null); setError('');
    api('/reservations/my', { query: { scope } })
      .then((d) => setList(d.data))
      .catch((err) => setError(err.message));
  }, [scope]);

  useEffect(load, [load]);

  return (
    <div className="stack">
      <div className="spread">
        <h1 style={{ margin: 0 }}>My reservations</h1>
        <Link to="/" className="btn">+ New booking</Link>
      </div>

      <div className="tabs">
        {['upcoming', 'past'].map((s) => (
          <button key={s} className={`tab ${scope === s ? 'active' : ''}`} onClick={() => setScope(s)}>
            {s === 'upcoming' ? 'Upcoming' : 'Past & cancelled'}
          </button>
        ))}
      </div>

      <Alert type="success">{message}</Alert>
      <Alert>{error}</Alert>
      {!list && !error && <Loading />}

      {list && list.length === 0 && (
        <div className="card muted">
          {scope === 'upcoming' ? <>No upcoming bookings. <Link to="/">Find a restaurant</Link></> : 'No past bookings yet.'}
        </div>
      )}

      {list?.map((r) => (
        <div key={r.id} className="card spread">
          <div>
            <div className="row" style={{ alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{r.restaurant.name}</h2>
              <StatusBadge status={r.status} />
            </div>
            <div className="muted small">{r.branch.name}</div>
            <div style={{ marginTop: 6 }}>
              {prettyDate(r.date)} · {r.time}–{r.endTime} · {r.partySize} guest(s)
            </div>
            <div className="small muted">Ref {r.reference}{r.statusReason && r.status !== 'confirmed' ? ` · ${r.statusReason}` : ''}</div>
          </div>
          <div className="row">
            <Link className="btn btn-secondary btn-sm" to={`/my/reservations/${r.reference}`}>Details</Link>
            {r.canCancel && <button className="btn btn-danger btn-sm" onClick={() => setCancelling(r)}>Cancel</button>}
          </div>
        </div>
      ))}

      {cancelling && (
        <CancelDialog
          reservation={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={(r) => { setCancelling(null); setMessage(`Booking ${r.reference} has been cancelled.`); load(); }}
        />
      )}
    </div>
  );
}
