import { useState } from 'react';
import { Button, Dialog, Textarea } from '../../components/ui';
import { guests, time12 } from '../../utils/format';

// Reason shown to the customer when rejecting or cancelling (UI page 8 note)
export default function ReasonDialog({ reservation, action, onClose, onSubmit }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const verb = action.to === 'rejected' ? 'Reject request' : 'Cancel booking';

  async function submit(e) {
    e.preventDefault();
    if (reason.trim().length < 3) { setError('Give the guest a reason'); return; }
    setBusy(true); setError('');
    try { await onSubmit(reason.trim()); } catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <Dialog title={`${verb} ${reservation.reference}?`} onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <p>{reservation.customer.name} · {time12(reservation.time)} · {guests(reservation.partySize)}</p>
        <Textarea label="Reason (sent to the guest)" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} error={error}
          placeholder={action.to === 'rejected' ? 'e.g. Fully booked for a private event' : 'e.g. Kitchen closed for maintenance'} />
        <div className="dialog-actions">
          <Button variant="secondary" onClick={onClose}>Back</Button>
          <Button type="submit" variant="danger" disabled={busy}>{busy ? 'Saving…' : verb}</Button>
        </div>
      </form>
    </Dialog>
  );
}