import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Alert, Field, Loading, StatusBadge } from '../../components/ui';
import { isoDate, newIdempotencyKey, prettyDate } from '../../utils/format';

// Restaurant details, availability and booking (FR-04, FR-05, FR-06, US-04/05/06)
export default function RestaurantPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();

  const [restaurant, setRestaurant] = useState(null);
  const [error, setError] = useState('');

  // The booking choices live in the URL so they survive a sign-in redirect
  const branchId = Number(params.get('branch')) || restaurant?.branches[0]?.id;
  const date = params.get('date') || isoDate(1);
  const partySize = Number(params.get('party') || 2);
  const time = params.get('time') || '';

  const [availability, setAvailability] = useState(null);
  const [availError, setAvailError] = useState('');
  const [specialRequest, setSpecialRequest] = useState('');
  const [booking, setBooking] = useState(null);
  const [bookError, setBookError] = useState('');
  const [busy, setBusy] = useState(false);
  const idemKey = useRef(newIdempotencyKey());

  useEffect(() => {
    api(`/restaurants/${id}`).then(setRestaurant).catch((err) => setError(err.message));
  }, [id]);

  const branch = useMemo(() => restaurant?.branches.find((b) => b.id === branchId), [restaurant, branchId]);

  useEffect(() => {
    if (!branchId) return;
    setAvailability(null); setAvailError('');
    api(`/branches/${branchId}/availability`, { query: { date, partySize } })
      .then(setAvailability)
      .catch((err) => setAvailError(err.message));
  }, [branchId, date, partySize]);

  function choose(changes) {
    // Always write the full selection so it is restored exactly after signing in
    const next = new URLSearchParams({ branch: branchId, date, party: partySize, ...(time && { time }) });
    for (const [k, v] of Object.entries(changes)) next.set(k, v);
    if (!('time' in changes)) next.delete('time'); // a new date/party/branch needs a new time
    setParams(next, { replace: true });
    setBooking(null); setBookError('');
    idemKey.current = newIdempotencyKey();
  }

  async function book() {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    setBusy(true); setBookError('');
    try {
      const d = await api('/reservations', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey.current },
        body: { branchId, date, time, partySize, ...(specialRequest.trim() && { specialRequest: specialRequest.trim() }) },
      });
      setBooking(d.reservation);
      window.dispatchEvent(new Event('notifications:changed'));
    } catch (err) {
      setBookError(err.message);
      // The slot was taken in the meantime: refresh the slots (exception flow E1)
      if (err.status === 409) {
        api(`/branches/${branchId}/availability`, { query: { date, partySize } }).then(setAvailability).catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Alert>{error}</Alert>;
  if (!restaurant) return <Loading />;

  const policy = branch?.bookingPolicy;
  const maxDate = policy ? isoDate(policy.bookingWindowDays) : undefined;
  const canBook = !user || user.role === 'customer';

  return (
    <div className="stack">
      <div>
        <Link to="/" className="small">← All restaurants</Link>
        <h1 style={{ marginTop: 8 }}>{restaurant.name}</h1>
        <p className="muted">{restaurant.cuisine} · {restaurant.description}</p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>
        {/* Left: branch information */}
        <div className="card">
          {restaurant.branches.length > 1 && (
            <Field label="Branch">
              <select value={branchId} onChange={(e) => choose({ branch: e.target.value })}>
                {restaurant.branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.city})</option>)}
              </select>
            </Field>
          )}
          {branch && (
            <>
              <h2>{branch.name}</h2>
              <p className="small">📍 {branch.address}{branch.city ? `, ${branch.city}` : ''}{branch.phone && <><br />📞 {branch.phone}</>}</p>

              <h3 style={{ fontSize: '1rem', marginTop: 16 }}>Opening hours</h3>
              <table>
                <tbody>
                  {branch.openingHours.map((d) => (
                    <tr key={d.dayOfWeek}>
                      <td style={{ padding: '4px 0' }}>{d.day}</td>
                      <td style={{ padding: '4px 0' }} className={d.periods.length ? '' : 'muted'}>
                        {d.periods.length ? d.periods.map((p) => `${p.open}–${p.close}`).join(', ') : 'Closed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <h3 style={{ fontSize: '1rem', marginTop: 16 }}>Booking policy</h3>
              <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>
                <li>{policy.confirmation === 'automatic' ? 'Bookings are confirmed instantly' : 'Bookings are confirmed by the restaurant'}</li>
                <li>Table held for {policy.durationMinutes} minutes</li>
                <li>Up to {policy.maxPartySize} guests online</li>
                <li>Book up to {policy.bookingWindowDays} days ahead, at least {policy.minNoticeMinutes} minutes in advance</li>
                <li>Free cancellation until {policy.cancellationCutoffHours} hour(s) before</li>
              </ul>
            </>
          )}
        </div>

        {/* Right: availability and booking */}
        <div className="card">
          <h2>Book a table</h2>

          {booking ? (
            <div>
              <Alert type="success">
                {booking.status === 'confirmed' ? 'Your table is confirmed!' : 'Request sent! The restaurant will confirm shortly.'}
              </Alert>
              <p style={{ fontSize: '1.1rem' }}>Booking reference: <b style={{ letterSpacing: 2 }}>{booking.reference}</b></p>
              <p>
                {prettyDate(booking.date)} at {booking.time} · {booking.partySize} guest(s)<br />
                Status: <StatusBadge status={booking.status} />
              </p>
              <div className="row">
                <Link className="btn" to={`/my/reservations/${booking.reference}`}>View booking</Link>
                <button className="btn btn-secondary" onClick={() => choose({})}>Book another</button>
              </div>
            </div>
          ) : (
            <>
              {!canBook && <Alert type="info">Restaurant staff accounts cannot make customer bookings.</Alert>}
              <div className="row">
                <div style={{ flex: 1, minWidth: 150 }}>
                  <label htmlFor="date">Date</label>
                  <input id="date" type="date" value={date} min={isoDate(0)} max={maxDate} onChange={(e) => e.target.value && choose({ date: e.target.value })} />
                </div>
                <div style={{ width: 110 }}>
                  <label htmlFor="party">Guests</label>
                  <select id="party" value={partySize} onChange={(e) => choose({ party: e.target.value })}>
                    {Array.from({ length: policy?.maxPartySize || 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </div>
              </div>

              <h3 style={{ fontSize: '1rem', margin: '18px 0 8px' }}>Available times · {prettyDate(date)}</h3>
              <Alert>{availError}</Alert>
              {!availability && !availError && <Loading text="Checking availability…" />}
              {availability && !availability.isOpen && <p className="muted">The restaurant is closed on this day.</p>}
              {availability?.isOpen && (
                <>
                  <div className="slots">
                    {availability.slots.map((s) => (
                      <button
                        key={s.time}
                        type="button"
                        className={`slot ${time === s.time ? 'selected' : ''}`}
                        disabled={!s.available}
                        title={s.reason === 'fully_booked' ? 'Fully booked' : s.reason === 'too_soon' ? 'Too soon to book' : ''}
                        onClick={() => { choose({ time: s.time }); }}
                      >
                        {s.time}
                      </button>
                    ))}
                  </div>
                  {availability.slots.every((s) => !s.available) && (
                    <p className="muted small">No tables left for {partySize} on this day. Try another date or party size.</p>
                  )}
                </>
              )}

              {time && canBook && (
                <div style={{ marginTop: 20 }}>
                  <Field label="Special request (optional)">
                    <textarea rows={2} maxLength={500} value={specialRequest} onChange={(e) => setSpecialRequest(e.target.value)} placeholder="e.g. high chair, birthday, window seat" />
                  </Field>
                  <Alert>{bookError}</Alert>
                  <p className="small">
                    <b>{prettyDate(date)}</b> at <b>{time}</b> for <b>{partySize}</b> guest(s) — {restaurant.name}, {branch?.name}
                  </p>
                  <button className="btn btn-block" disabled={busy} onClick={book}>
                    {busy ? 'Booking…' : user ? 'Confirm booking' : 'Sign in to book'}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
