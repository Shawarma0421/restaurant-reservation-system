import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Alert, Button, Card, Input, Loading, Select, fieldErrorsOf } from '../../components/ui';
import { serviceRows } from './ServicePeriods';

const NUMBER_FIELDS = [
  ['bookingWindowDays', 'Booking window (days ahead)'],
  ['defaultDurationMinutes', 'Booking duration (minutes)'],
  ['slotIntervalMinutes', 'Slot interval (minutes)'],
  ['cancellationCutoffHours', 'Cancellation cut-off (hours before arrival)'],
  ['noShowGraceMinutes', 'No-show grace period (minutes)'],
  ['maxPartySize', 'Maximum party size'],
  ['minNoticeMinutes', 'Minimum notice (minutes)'],
  ['turnaroundBufferMinutes', 'Cleaning buffer (minutes)'],
];

// Booking rules + service period summary (UI page 10)
export default function BookingRulesTab({ branchId, goTo }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/manage/branches/${branchId}`).then((d) => { setData(d); setForm(d.branch); }).catch((err) => setMsg({ _: err.message }));
  }, [branchId]);

  async function save(e) {
    e.preventDefault();
    setBusy(true); setMsg({});
    const body = { autoConfirm: form.autoConfirm };
    for (const [k] of NUMBER_FIELDS) body[k] = Number(form[k]);
    try {
      const d = await api(`/manage/branches/${branchId}`, { method: 'PATCH', body });
      setForm(d.branch);
      setMsg({ ok: 'Booking rules saved. They apply to new bookings; existing bookings keep their times.' });
    } catch (err) { setMsg({ _: err.message, ...fieldErrorsOf(err) }); }
    finally { setBusy(false); }
  }

  if (!form) return msg._ ? <Alert type="error">{msg._}</Alert> : <Loading />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="split">
      <Card as="form" onSubmit={save} noValidate>
        <div className="stack">
          <h2 className="card-title">Booking rules</h2>
          {msg.ok && <Alert type="success">{msg.ok}</Alert>}
          {msg._ && <Alert type="error">{msg._}</Alert>}
          <div className="grid-2" style={{ alignItems: 'end' }}>
            <Select label="Confirmation mode" value={form.autoConfirm ? 'auto' : 'manual'}
              onChange={(e) => setForm({ ...form, autoConfirm: e.target.value === 'auto' })}
              options={[['manual', 'Manual approval'], ['auto', 'Automatic confirmation']]} />
            {NUMBER_FIELDS.map(([k, label]) => (
              <Input key={k} label={label} type="number" min="0" value={form[k]} onChange={set(k)} error={msg[k]} />
            ))}
          </div>
          <div><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save booking rules'}</Button></div>
        </div>
      </Card>

      <Card className="stack">
        <h2 className="card-title">Service periods</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Days</th><th>Opening hours</th><th>Bookable services</th></tr></thead>
            <tbody>
              {serviceRows(data.hours).map((r) => (
                <tr key={r.days}><td>{r.days}</td><td>{r.hours}</td><td>{r.services.length ? r.services.map((s) => <div key={s}>{s}</div>) : '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div><Button variant="secondary" onClick={() => goTo('hours')}>Edit hours &amp; services</Button></div>
        <Alert type="info">Review affected future reservations before saving changes to hours, capacity or booking rules.</Alert>
      </Card>
    </div>
  );
}