import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { STATUS_LABEL } from '../../config/copy';
import { guests, shortDate, stamp, time12 } from '../../utils/format';
import { Alert, Button, Card, KV, Loading, Select, StatusChip } from '../../components/ui';
import { ACTIONS } from './actions';

// Restaurant staff · Details of the selected reservation, with its actions and history (UI page 8, FR-09, US-10)
export default function ReservationPanel({ branchId, reference, actions }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tableId, setTableId] = useState('');

  // Reload when another booking is picked, or after an action has changed this one
  useEffect(() => {
    let live = true;
    setError('');
    api(`/staff/branches/${branchId}/reservations/${reference}`)
      .then((d) => { if (live) { setData(d); setTableId(''); } })
      .catch((err) => { if (live) setError(err.message); });
    return () => { live = false; };
  }, [branchId, reference, actions.message]);

  if (error) return <Card><Alert type="error">{error}</Alert></Card>;
  if (!data) return <Card className="sticky-panel"><Loading /></Card>;
  const switching = data.reservation.reference !== reference;

  const r = data.reservation;
  const options = ACTIONS[r.status] || [];
  const canPickTable = ['pending', 'confirmed', 'seated'].includes(r.status) && data.freeTables.length > 0;

  function run(action) {
    // When confirming, send the table staff picked (otherwise the server picks the smallest free one)
    const extra = action.to === 'confirmed' && tableId ? { tableId: Number(tableId) } : undefined;
    actions.run(r, action, extra);
  }

  return (
    <Card className={`stack sticky-panel ${switching ? 'is-refreshing' : ''}`} aria-label={`Reservation ${r.reference}`} aria-busy={switching}>
      <div className="spread">
        <div>
          <p className="eyebrow">Reservation</p>
          <h2 className="ops-title" style={{ fontSize: 'var(--text-xl)' }}>{r.reference}</h2>
        </div>
        <StatusChip status={r.status} />
      </div>

      {actions.error && <Alert type="error">{actions.error}</Alert>}

      <KV rows={[
        ['Guest', r.customer?.name],
        r.customer?.phone && ['Phone', <a key="p" href={`tel:${r.customer.phone}`}>{r.customer.phone}</a>],
        r.customer?.email && ['Email', r.customer.email],
        ['Date', shortDate(r.date)],
        ['Time', `${time12(r.time)}${r.endTime ? ` – ${time12(r.endTime)}` : ''}${r.service ? ` · ${r.service}` : ''}`],
        ['Party', guests(r.partySize)],
        ['Asked for', r.seatingArea || 'No preference'],
        ['Table', r.table ? `${r.table}${r.tableCapacity ? ` (seats ${r.tableCapacity})` : ''}${r.tableArea ? ` · ${r.tableArea}` : ''}` : 'Not assigned yet'],
      ]} />

      {r.specialRequest && <div className="note-box"><b>Special request</b>{r.specialRequest}</div>}
      {r.statusReason && <div className="note-box"><b>Reason given</b>{r.statusReason}</div>}

      {canPickTable && (
        <div className="row">
          <Select label={r.status === 'pending' ? 'Table to assign' : 'Move to table'} value={tableId} onChange={(e) => setTableId(e.target.value)}
            options={[['', r.status === 'pending' ? `Smallest free table${r.seatingArea ? ` (${r.seatingArea} first)` : ''}` : 'Choose a table'],
              ...data.freeTables.map((t) => [t.id, `${t.label} · seats ${t.capacity}${t.area ? ` · ${t.area}` : ''}${t.area && t.area === r.seatingArea ? ' (requested)' : ''}`])]} />
          {r.status !== 'pending' && (
            <Button variant="secondary" disabled={!tableId || actions.busy} onClick={() => actions.moveTable(r, tableId)}>Move table</Button>
          )}
        </div>
      )}

      {options.length > 0 && (
        <div className="row-center">
          {options.map((a) => (
            <Button key={a.to} variant={a.variant} disabled={actions.busy} onClick={() => run(a)}>{a.label}</Button>
          ))}
        </div>
      )}

      {data.history.length > 0 && (
        <div className="stack">
          <h3 className="card-title">History</h3>
          {data.history.map((h, i) => (
            <div key={i} className={i ? 'activity-item' : ''}>
              <p className="small"><b>{h.from ? `${STATUS_LABEL[h.from] || h.from} → ` : ''}{STATUS_LABEL[h.to] || h.to}</b>{h.by ? ` · ${h.by}` : ''}</p>
              {h.reason && <p className="small">{h.reason}</p>}
              <p className="xsmall muted">{stamp(h.at)}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
