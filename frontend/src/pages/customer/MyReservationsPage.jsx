import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { CUSTOMER_STATUS_TEXT, TIMEZONE_LABEL } from '../../config/copy';
import { clockTime, guests, shortDate, stamp, time12 } from '../../utils/format';
import { Alert, Button, Card, Empty, KV, Loading, StatusChip, Tabs } from '../../components/ui';
import { selectionQuery } from './bookingParams';

const ACTIVITY = {
  pending: ['Request received', 'The restaurant will review your request and notify you here.'],
  confirmed: ['Reservation confirmed', 'Your table is booked. We look forward to seeing you.'],
  rejected: ['Request declined', 'The restaurant could not accept this request.'],
  cancelled: ['Reservation cancelled', 'This booking has been cancelled.'],
  seated: ['Seated', 'Enjoy your meal.'],
  completed: ['Visit completed', 'Thank you for dining with us.'],
  no_show: ['Marked as no-show', 'The restaurant recorded that the party did not arrive.'],
};

function BookingCard({ r, selected, onSelect, onCancel, onEdit }) {
  return (
    <Card className={`stack ${selected ? 'is-selected' : ''}`} onClick={onSelect} style={{ cursor: 'pointer' }} aria-current={selected || undefined}>
      <div className="spread" style={{ alignItems: 'flex-start' }}>
        <h2 className="card-title" style={{ fontSize: 'var(--text-xl)' }}>{r.restaurant.name}</h2>
        <StatusChip status={r.status} />
      </div>
      <p>{shortDate(r.date)} · {time12(r.time)} {TIMEZONE_LABEL} · {guests(r.partySize)}</p>
      <div className="ref-block">
        <div className="eyebrow">Booking reference</div>
        <div className="ref-code">{r.reference}</div>
      </div>
      <KV rows={[
        ['Branch', r.branch.name],
        ['Status', CUSTOMER_STATUS_TEXT[r.status]],
        r.table && ['Table', r.tableArea ? `${r.table} · ${r.tableArea}` : r.table],
        !r.table && ['Seating area', r.seatingArea || 'No preference'],
        r.specialRequest && ['Note', r.specialRequest],
      ]} />
      {(r.canEdit || r.canCancel) && (
        <div className="row-center" onClick={(e) => e.stopPropagation()}>
          {/* A pending request is still a request; once confirmed it is a booking */}
          {r.canEdit && <Button variant="secondary" onClick={onEdit}>{r.status === 'pending' ? 'Edit request' : 'Change booking'}</Button>}
          {r.canCancel && <Button variant="danger" onClick={onCancel}>{r.status === 'pending' ? 'Withdraw request' : 'Cancel booking'}</Button>}
        </div>
      )}
      {r.canCancel && <p className="small muted">You can change or cancel online until {clockTime(r.cancelBefore)} {TIMEZONE_LABEL} on {shortDate(new Date(r.cancelBefore).toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }))}.</p>}
      {['pending', 'confirmed'].includes(r.status) && !r.canCancel && <p className="small muted">Online changes have closed. Please call the restaurant{r.branch.phone ? ` on ${r.branch.phone}` : ''}.</p>}
    </Card>
  );
}

// Customer · Booking details and tracking (UI page 6, FR-06–08, FR-13)
export default function MyReservationsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const scope = params.get('tab') === 'past' ? 'past' : 'upcoming';
  const [list, setList] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    params.get('new') ? 'Your request has been sent.' : params.get('updated') ? 'Your changes have been saved.' : ''
  );

  const load = useCallback(() => {
    setError('');
    return api('/reservations/my', { query: { scope } }).then((d) => { setList(d.data); return d.data; }).catch((err) => setError(err.message));
  }, [scope]);

  useEffect(() => { load(); }, [load]);

  const selectedRef = params.get('ref') || list?.[0]?.reference;
  const selected = list?.find((r) => r.reference === selectedRef) || list?.[0];

  // Load the activity for the selected booking. The previous one stays on screen (dimmed) until
  // the new one arrives, so the page does not collapse and jump on every click.
  useEffect(() => {
    setCancelling(false);
    if (!selected) return undefined;
    let live = true;
    api(`/reservations/my/${selected.reference}`).then((d) => { if (live) setDetail({ ...d, ref: selected.reference }); }).catch(() => {});
    return () => { live = false; };
  }, [selected?.reference, selected?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  function select(ref) {
    if (ref === selected?.reference && !params.get('new') && !params.get('updated')) return; // already showing it
    const next = new URLSearchParams(params);
    next.set('ref', ref); next.delete('new'); next.delete('updated');
    setParams(next, { replace: true });
  }

  async function confirmCancel() {
    setBusy(true);
    try {
      await api(`/reservations/my/${selected.reference}/cancel`, { method: 'POST', body: {} });
      window.dispatchEvent(new Event('notifications:changed'));
      setMessage(`Booking ${selected.reference} has been cancelled.`);
      setCancelling(false);
      await load();
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  const edit = (r) => navigate(`/restaurants/${r.restaurant.id}?${selectionQuery({ branch: r.branch.id, date: r.date, party: r.partySize, time: r.time, edit: r.reference, area: r.seatingArea || '' })}`);
  const history = detail?.history ? [...detail.history].reverse() : [];

  return (
    <div className="stack-lg">
      <div>
        <h1 className="display page-title">My reservations</h1>
        <p className="lead">Track upcoming bookings and view your reservation history.</p>
      </div>
      <Tabs tabs={[{ id: 'upcoming', label: 'Upcoming' }, { id: 'past', label: 'Past' }]} active={scope}
        onChange={(t) => setParams(t === 'past' ? { tab: 'past' } : {})} label="Reservations" />

      {message && <Alert type="success">{message}</Alert>}
      {error && <Alert type="error">{error}</Alert>}
      {!list && !error && <Loading />}
      {list?.length === 0 && (
        <Card><Empty>{scope === 'upcoming' ? <>No upcoming bookings. <Link to="/">Find a restaurant</Link></> : 'No past bookings yet.'}</Empty></Card>
      )}

      {list?.length > 0 && (
        <div className="split">
          <div className="stack">
            {list.map((r) => (
              <BookingCard key={r.id} r={r} selected={r.reference === selected?.reference} onSelect={() => select(r.reference)}
                onEdit={() => edit(r)} onCancel={() => { select(r.reference); setCancelling(true); }} />
            ))}
          </div>

          <Card className={`stack sticky-panel ${detail && detail.ref !== selected?.reference ? 'is-refreshing' : ''}`} aria-live="polite">
            <h2 className="card-title" style={{ fontSize: 'var(--text-xl)' }}>Booking activity</h2>
            {!detail && <div className="activity-loading"><Loading /></div>}
            {history.map((h, i) => {
              const [title, text] = ACTIVITY[h.to];
              return (
                <div key={i} className={i ? 'activity-item' : ''}>
                  {i === 0 ? <div className="note-box"><b>{title}</b>{h.reason || text}</div> : <><b>{title}</b>{h.reason && <p className="small">{h.reason}</p>}</>}
                  <p className="small muted" style={{ marginTop: 6 }}>{stamp(h.at)}</p>
                </div>
              );
            })}

            {cancelling && selected?.canCancel && (
              <>
                <hr className="divider" />
                <h3 className="card-title" style={{ fontSize: 'var(--text-xl)' }}>Cancellation confirmation</h3>
                <p>Cancel booking {selected.reference} for {guests(selected.partySize)} at {time12(selected.time)}?</p>
                <div className="row-center">
                  <Button variant="secondary" onClick={() => setCancelling(false)}>Keep reservation</Button>
                  <Button variant="danger" onClick={confirmCancel} disabled={busy}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</Button>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}