import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Loading, StatusBadge } from '../../components/ui';
import { STATUS_LABEL, prettyDate, prettyDateTime } from '../../utils/format';
import CancelDialog from './CancelDialog';

export default function ReservationDetailPage() {
  const { reference } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(() => {
    api(`/reservations/my/${reference}`).then(setData).catch((err) => setError(err.message));
  }, [reference]);

  useEffect(load, [load]);

  if (error) return <><Link to="/my/reservations" className="small">← My reservations</Link><Alert>{error}</Alert></>;
  if (!data) return <Loading />;
  const r = data.reservation;

  return (
    <div className="stack" style={{ maxWidth: 700 }}>
      <Link to="/my/reservations" className="small">← My reservations</Link>

      <div className="card">
        <div className="spread">
          <div>
            <h1 style={{ marginBottom: 4 }}>{r.restaurant.name}</h1>
            <div className="muted">{r.branch.name}{r.branch.address ? ` · ${r.branch.address}` : ''}</div>
          </div>
          <StatusBadge status={r.status} />
        </div>

        <table style={{ marginTop: 16 }}>
          <tbody>
            <tr><th>Reference</th><td><b style={{ letterSpacing: 2 }}>{r.reference}</b></td></tr>
            <tr><th>Date</th><td>{prettyDate(r.date)}</td></tr>
            <tr><th>Time</th><td>{r.time} – {r.endTime}</td></tr>
            <tr><th>Guests</th><td>{r.partySize}</td></tr>
            {r.table && <tr><th>Table</th><td>{r.table}</td></tr>}
            {r.specialRequest && <tr><th>Special request</th><td>{r.specialRequest}</td></tr>}
            {r.statusReason && <tr><th>Note</th><td>{r.statusReason}</td></tr>}
            {r.branch.phone && <tr><th>Restaurant phone</th><td>{r.branch.phone}</td></tr>}
          </tbody>
        </table>

        {r.canCancel && (
          <div style={{ marginTop: 16 }}>
            <button className="btn btn-danger" onClick={() => setCancelling(true)}>Cancel booking</button>
            <div className="muted small" style={{ marginTop: 6 }}>Free cancellation until {prettyDateTime(r.cancelBefore)}</div>
          </div>
        )}
        {!r.canCancel && ['pending', 'confirmed'].includes(r.status) && (
          <p className="muted small" style={{ marginTop: 16 }}>Online cancellation has closed. Please call the restaurant to make changes.</p>
        )}
      </div>

      <div className="card">
        <h2>History</h2>
        <ul style={{ paddingLeft: 18, margin: 0 }}>
          {data.history.map((h, i) => (
            <li key={i} style={{ marginBottom: 6 }}>
              <b>{STATUS_LABEL[h.to]}</b> <span className="muted small">· {prettyDateTime(h.at)}</span>
              {h.reason && <div className="small">{h.reason}</div>}
            </li>
          ))}
        </ul>
      </div>

      {cancelling && (
        <CancelDialog reservation={r} onClose={() => setCancelling(false)} onCancelled={() => { setCancelling(false); load(); }} />
      )}
    </div>
  );
}
