import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { COPY, TIMEZONE_LABEL } from '../../config/copy';
import { guests, longDate, newIdempotencyKey, time12 } from '../../utils/format';
import { Alert, Button, Card, KV, Loading, Textarea } from '../../components/ui';
import { readSelection, selectionQuery } from './bookingParams';

// Customer · Review and submit (UI page 5, FR-05/06, US-06)
export default function ReviewPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sel = readSelection(params);

  const [restaurant, setRestaurant] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState('');
  const [error, setError] = useState('');
  const key = useRef(newIdempotencyKey()); // one key per review: a repeated click returns the same booking

  useEffect(() => { api(`/restaurants/${id}`).then(setRestaurant).catch((err) => setError(err.message)); }, [id]);

  const branch = restaurant?.branches.find((b) => b.id === sel.branch);
  const staffApproval = branch?.bookingPolicy.confirmation !== 'automatic';
  const backToSelection = (withTime) => navigate(`/restaurants/${id}?${selectionQuery({ ...sel, time: withTime ? sel.time : '' })}`);

  async function send() {
    setBusy(true); setConflict(''); setError('');
    try {
      const body = { date: sel.date, time: sel.time, partySize: sel.party, seatingArea: sel.area || null, ...(note.trim() && { specialRequest: note.trim() }) };
      const d = sel.edit
        ? await api(`/reservations/my/${sel.edit}`, { method: 'PATCH', body })
        : await api('/reservations', { method: 'POST', headers: { 'Idempotency-Key': key.current }, body: { ...body, branchId: sel.branch } });
      window.dispatchEvent(new Event('notifications:changed'));
      navigate(`/my/reservations?ref=${d.reservation.reference}&${sel.edit ? 'updated' : 'new'}=1`);
    } catch (err) {
      if (err.status === 409) setConflict(err.message); // slot taken meanwhile: keep date + party, offer another time
      else setError(err.message);
      setBusy(false);
    }
  }

  if (error && !restaurant) return <Alert type="error">{error}</Alert>;
  if (!restaurant) return <Loading />;
  if (!branch || !sel.date || !sel.time) {
    return <Alert type="info" title="Choose a time first"><Link to={`/restaurants/${id}`}>Back to {restaurant.name}</Link></Alert>;
  }

  return (
    <div>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Discover</Link> / <Link to={`/restaurants/${id}?${selectionQuery(sel)}`}>{restaurant.name}</Link> / Review
      </nav>
      <h1 className="display page-title">{sel.edit ? 'Review your changes' : 'Review reservation'}</h1>
      <p className="lead">Check your selection before sending it to the restaurant.</p>

      <div className="split" style={{ marginTop: 'var(--space-6)' }}>
        <Card title="Booking details">
          <KV rows={[
            ['Restaurant', `${restaurant.name} · ${branch.name}`],
            ['Date', longDate(sel.date)],
            ['Time', `${time12(sel.time)} ${TIMEZONE_LABEL}`],
            ['Guests', guests(sel.party)],
            ['Seating area', sel.area || 'No preference'],
            ['Booked by', user.fullName],
            sel.edit && ['Booking reference', sel.edit],
          ]} />
          <Button variant="secondary" style={{ marginTop: 'var(--space-3)' }} onClick={() => backToSelection(true)}>Edit selection</Button>
        </Card>

        <Card title={sel.edit ? 'Send your changes' : 'Send your request'} className="stack">
          {staffApproval
            ? <Alert type="info" title={COPY.staffApprovalTitle}>{COPY.staffApprovalText}</Alert>
            : <Alert type="info" title={COPY.instantTitle}>{COPY.instantText}</Alert>}
          <p>Cancel up to {branch.bookingPolicy.cancellationCutoffHours} hours before the reservation time. Track updates in My reservations.</p>
          <Textarea label="Note for the restaurant (optional)" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. high chair, birthday, window seat" />
          {error && <Alert type="error">{error}</Alert>}
          {conflict ? (
            <>
              <Alert type="error" title={`${time12(sel.time)} is no longer available${sel.area ? ` in ${sel.area}` : ''}.`}>Your date and party size have been kept. Choose another {sel.area ? 'area or ' : ''}time.</Alert>
              <Button variant="secondary" onClick={() => backToSelection(false)}>Choose another {sel.area ? 'area or ' : ''}time</Button>
            </>
          ) : (
            <div className="mobile-sticky-action">
              <Button onClick={send} disabled={busy}>
                {busy ? 'Sending…' : sel.edit ? 'Save changes' : staffApproval ? 'Send reservation request' : 'Confirm reservation'}
              </Button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}