import { useState } from 'react';
import { api } from '../../api/client';
import { STATUS_LABEL } from '../../config/copy';

// Shared logic for changing a reservation's status from the list or the schedule
export function useStatusActions(branchId, onDone) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [reasonFor, setReasonFor] = useState(null); // { reservation, action }

  async function change(reservation, to, extra = {}) {
    setBusy(true); setError(''); setMessage('');
    try {
      const d = await api(`/staff/branches/${branchId}/reservations/${reservation.reference}/status`, { method: 'PATCH', body: { status: to, ...extra } });
      setMessage(`${reservation.reference} is now ${STATUS_LABEL[to]}${d.reservation.table && to === 'confirmed' ? ` at table ${d.reservation.table}` : ''}.`);
      setReasonFor(null);
      onDone?.();
    } catch (err) {
      if (extra.reason) throw err; // shown inside the reason dialog
      setError(`${reservation.reference}: ${err.message}`);
    } finally { setBusy(false); }
  }

  function run(reservation, action, extra) {
    if (action.needsReason) setReasonFor({ reservation, action });
    else change(reservation, action.to, extra);
  }

  async function moveTable(reservation, tableId) {
    setError(''); setMessage('');
    try {
      const d = await api(`/staff/branches/${branchId}/reservations/${reservation.reference}/table`, { method: 'PATCH', body: { tableId: Number(tableId) } });
      setMessage(`${reservation.reference} moved to table ${d.reservation.table}.`);
      onDone?.();
    } catch (err) { setError(err.message); }
  }

  return { busy, message, error, setError, reasonFor, setReasonFor, run, change, moveTable };
}