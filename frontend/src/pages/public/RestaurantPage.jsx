import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { COPY, TIMEZONE_LABEL } from '../../config/copy';
import { groupDays, guests, isoDate, photo, shiftDate, time12, minutes } from '../../utils/format';
import { Alert, Button, Card, Field, Loading, Select } from '../../components/ui';
import { readSelection, selectionQuery } from '../customer/bookingParams';

// "Tue–Sun · 12:00 PM – 10:00 PM", "Monday · Closed"
function hoursSummary(branch) {
  return groupDays((d) => {
    const p = branch.openingHours[d].periods;
    if (!p.length) return 'Closed';
    const open = p.reduce((a, x) => (minutes(x.open) < minutes(a) ? x.open : a), p[0].open);
    const close = p.reduce((a, x) => (minutes(x.close) > minutes(a) ? x.close : a), p[0].close);
    return `${time12(open)} – ${time12(close)}`;
  });
}

function listTimes(times) {
  const t = times.map(time12);
  if (t.length === 1) return `${t[0]} is unavailable.`;
  if (t.length <= 3) return `${t.slice(0, -1).join(', ')} and ${t[t.length - 1]} are unavailable.`;
  return `${t.length} times are fully booked.`;
}

// Customer · Restaurant profile and availability (UI page 4, FR-04/05)
export default function RestaurantPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sel = readSelection(params);

  const [restaurant, setRestaurant] = useState(null);
  const [error, setError] = useState('');
  const [availability, setAvailability] = useState(null);
  const [availError, setAvailError] = useState('');

  useEffect(() => {
    api(`/restaurants/${id}`).then(setRestaurant).catch((err) => setError(err.message));
  }, [id]);

  const branch = useMemo(
    () => restaurant?.branches.find((b) => b.id === sel.branch) || restaurant?.branches[0],
    [restaurant, sel.branch]
  );
  const date = sel.date || isoDate(1);
  const policy = branch?.bookingPolicy;

  useEffect(() => {
    if (!branch) return;
    setAvailability(null); setAvailError('');
    api(`/branches/${branch.id}/availability`, { query: { date, partySize: sel.party } })
      .then(setAvailability)
      .catch((err) => setAvailError(err.message));
  }, [branch, date, sel.party]);

  function choose(changes) {
    const next = { ...sel, branch: branch?.id, date, ...changes };
    if (!('time' in changes)) next.time = ''; // a new date, party or branch needs a new time
    setParams(selectionQuery(next), { replace: true });
  }

  if (error) return <Alert type="error">{error}</Alert>;
  if (!restaurant) return <Loading />;

  const canBook = !user || user.role === 'customer';
  const groups = availability?.slots.reduce((acc, s) => { (acc[s.service] ||= []).push(s); return acc; }, {}) || {};
  const fullyBooked = availability?.slots.filter((s) => s.reason === 'fully_booked').map((s) => s.time) || [];
  const noneFree = availability?.isOpen && availability.slots.every((s) => !s.available);
  const review = () => navigate(`/restaurants/${id}/review?${selectionQuery({ ...sel, branch: branch.id, date })}`);

  return (
    <div>
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Discover</Link> / {restaurant.name}</nav>
      <div className="split">
        <div className="stack">
          {restaurant.imageUrl && <img className="venue-photo" src={photo(restaurant.imageUrl, 1200)} alt={`Dining room at ${restaurant.name}`} />}
          <div>
            <h1 className="display page-title">{restaurant.name}</h1>
            <p className="lead">{restaurant.cuisine} · {branch?.name}, {branch?.city}</p>
          </div>
          <p>{restaurant.description}</p>

          {restaurant.branches.length > 1 && (
            <Select label="Branch" value={branch.id} onChange={(e) => choose({ branch: Number(e.target.value) })}
              options={restaurant.branches.map((b) => [b.id, `${b.name}, ${b.city}`])} />
          )}

          {branch && (
            <div className="grid-2">
              <Card>
                <h2 className="card-title" style={{ marginBottom: 8 }}>Opening hours</h2>
                {hoursSummary(branch).map((g) => <p key={g.label}>{g.label} · {g.value}</p>)}
              </Card>
              <Card>
                <h2 className="card-title" style={{ marginBottom: 8 }}>Reservation policy</h2>
                <p>{policy.confirmation === 'automatic' ? 'Available tables are confirmed instantly.' : 'Staff confirm your request in the app.'}</p>
                <p>Cancel up to {policy.cancellationCutoffHours} hours before your visit.</p>
              </Card>
            </div>
          )}
        </div>

        <Card className="stack sticky-panel">
          <div>
            <h2 className="display page-title" style={{ fontSize: 'var(--text-2xl)' }}>{sel.edit ? 'Change your reservation' : 'Reserve a table'}</h2>
            <p className="lead">Choose a date and party size to see available times.</p>
          </div>
          {sel.edit && <Alert type="info" title={`Editing ${sel.edit}`}>Pick a new date, party size or time, then review your changes.</Alert>}
          {!canBook && <Alert type="info">Restaurant team accounts cannot make customer bookings.</Alert>}

          <div className="grid-2">
            <Field label="Date">
              {(a) => <input className="input" type="date" {...a} value={date} min={isoDate(0)} max={policy ? shiftDate(isoDate(0), policy.bookingWindowDays) : undefined}
                onChange={(e) => e.target.value && choose({ date: e.target.value })} />}
            </Field>
            <Select label="Guests" value={sel.party} onChange={(e) => choose({ party: Number(e.target.value) })}
              hint={policy ? `Online bookings for 1–${policy.maxPartySize} guests` : undefined}
              options={Array.from({ length: policy?.maxPartySize || 8 }, (_, i) => [i + 1, guests(i + 1)])} />
          </div>

          <div>
            <div className="label" style={{ marginBottom: 8 }}>Available times · <span className="muted">{TIMEZONE_LABEL}</span></div>
            {availError && <Alert type="error">{availError}</Alert>}
            {!availability && !availError && <Loading text="Checking availability…" />}
            {availability && !availability.isOpen && <Alert type="info" title="Closed on this day" inline>Choose another date.</Alert>}
            {noneFree && <Alert type="info" title={COPY.noTimes} inline>{COPY.noTimesText}</Alert>}
            {availability?.isOpen && Object.entries(groups).map(([service, slots]) => (
              <div className="slot-group" key={service}>
                {Object.keys(groups).length > 1 && <div className="small muted" style={{ marginBottom: 6 }}>{service}</div>}
                <div className="slot-grid">
                  {slots.map((s) => (
                    <button key={s.time} type="button" className={`slot ${sel.time === s.time ? 'selected' : ''}`} disabled={!s.available}
                      aria-pressed={sel.time === s.time}
                      aria-label={`${time12(s.time)}${s.available ? '' : s.reason === 'too_soon' ? ', too soon to book' : ', fully booked'}`}
                      onClick={() => choose({ time: s.time })}>
                      {time12(s.time)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            {fullyBooked.length > 0 && !noneFree && <p className="small muted" style={{ marginTop: 8 }}>{listTimes(fullyBooked)}</p>}
          </div>

          {canBook && (
            <div className="mobile-sticky-action">
              <Button onClick={review} disabled={!sel.time}>{sel.edit ? 'Review changes' : 'Review reservation'}</Button>
              {!user && <p className="small muted" style={{ marginTop: 8 }}>Sign in to submit a reservation request.</p>}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}