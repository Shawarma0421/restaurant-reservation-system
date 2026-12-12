import { useState } from 'react';
import { api } from '../../api/client';
import { Alert, Field, Modal } from '../../components/ui';
import { prettyDate } from '../../utils/format';

// Asks for confirmation before cancelling (FR-08, US-08)
export default function CancelDialog({ reservation, onClose, onCancelled }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true); setError('');
    try {
      const d = await api(`/reservations/my/${reservation.reference}/cancel`, {
        method: 'POST',
        body: reason.trim() ? { reason: reason.trim() } : {},
      });
      window.dispatchEvent(new Event('notifications:changed'));
      onCancelled(d.reservation);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Cancel booking?" onClose={onClose}>
      <p>
        <b>{reservation.restaurant.name}</b> — {reservation.branch.name}<br />
        {prettyDate(reservation.date)} at {reservation.time} · {reservation.partySize} guest(s)<br />
        Reference <b>{reservation.reference}</b>
      </p>
      <Field label="Reason (optional)">
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Change of plans" />
      </Field>
      <Alert>{error}</Alert>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-secondary" onClick={onClose}>Keep booking</button>
        <button className="btn btn-danger" onClick={confirm} disabled={busy}>{busy ? 'Cancelling…' : 'Cancel booking'}</button>
      </div>
    </Modal>
  );
}
