import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Alert, Field, Loading } from '../../components/ui';

const NUMBER_FIELDS = [
  ['slotIntervalMinutes', 'Time slot interval (minutes)', 'How often a new booking time starts, e.g. every 30 minutes'],
  ['defaultDurationMinutes', 'Booking duration (minutes)', 'How long a table is held for each booking'],
  ['turnaroundBufferMinutes', 'Cleaning buffer (minutes)', 'Extra time after each booking before the table can be rebooked'],
  ['bookingWindowDays', 'Booking window (days)', 'How far ahead customers can book'],
  ['minNoticeMinutes', 'Minimum notice (minutes)', 'How late a same-day booking can be made'],
  ['maxPartySize', 'Maximum party size', 'Largest group that can book online'],
  ['cancellationCutoffHours', 'Cancellation cut-off (hours)', 'Customers can cancel online until this many hours before'],
  ['noShowGraceMinutes', 'No-show grace period (minutes)', 'Wait this long before marking a guest as no-show'],
];

// Branch details and booking rules (FR-10, US-12)
export default function SettingsTab({ branchId }) {
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/manage/branches/${branchId}`).then((d) => setForm(d.branch)).catch((err) => setMsg({ error: err.message }));
  }, [branchId]);

  async function save(e) {
    e.preventDefault();
    setBusy(true); setMsg({}); setErrors({});
    const body = {
      name: form.name,
      address: form.address || null,
      city: form.city || null,
      phone: form.phone || null,
      autoConfirm: form.autoConfirm,
    };
    for (const [key] of NUMBER_FIELDS) body[key] = Number(form[key]);
    try {
      const d = await api(`/manage/branches/${branchId}`, { method: 'PATCH', body });
      setForm(d.branch);
      setMsg({ success: 'Settings saved. New rules apply to new bookings; existing bookings keep their times.' });
    } catch (err) {
      setMsg({ error: err.message });
      setErrors(err.fieldErrors ? err.fieldErrors() : {});
    } finally {
      setBusy(false);
    }
  }

  if (!form) return msg.error ? <Alert>{msg.error}</Alert> : <Loading />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  return (
    <form className="stack" onSubmit={save} noValidate>
      <Alert type="success">{msg.success}</Alert>
      <Alert>{msg.error}</Alert>

      <div className="card">
        <h2>Branch details</h2>
        <div className="grid">
          <Field label="Branch name" error={errors.name}><input value={form.name} onChange={set('name')} /></Field>
          <Field label="Phone" error={errors.phone}><input value={form.phone || ''} onChange={set('phone')} /></Field>
          <Field label="Address" error={errors.address}><input value={form.address || ''} onChange={set('address')} /></Field>
          <Field label="City" error={errors.city}><input value={form.city || ''} onChange={set('city')} /></Field>
        </div>
      </div>

      <div className="card">
        <h2>Booking rules</h2>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16, fontWeight: 400 }}>
          <input type="checkbox" checked={form.autoConfirm} onChange={set('autoConfirm')} style={{ width: 'auto' }} />
          <span><b>Confirm bookings automatically</b> — if off, staff must approve each booking</span>
        </label>
        <div className="grid">
          {NUMBER_FIELDS.map(([key, label, hint]) => (
            <Field key={key} label={label} error={errors[key]} hint={hint}>
              <input type="number" min="0" value={form[key]} onChange={set(key)} />
            </Field>
          ))}
        </div>
      </div>

      <div><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div>
    </form>
  );
}