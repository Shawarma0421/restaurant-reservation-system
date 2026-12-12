import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useScope } from '../../layouts/OpsLayout';
import { STATUS_LABEL, TIMEZONE_LABEL } from '../../config/copy';
import { dayMonthYear, isoDate, time12 } from '../../utils/format';
import { Alert, Button, Card, Empty, Field, Loading, Select, StatCard } from '../../components/ui';

const STATUS_ORDER = ['confirmed', 'seated', 'completed', 'pending', 'cancelled', 'rejected', 'no_show'];

// Restaurant manager · Reservation report (UI page 12, FR-12, US-13)
export default function ReportsPage() {
  const { branches, branch, setBranchId } = useScope();
  const [form, setForm] = useState({ branch: branch.id, from: isoDate(-6), to: isoDate(0) });
  const [applied, setApplied] = useState(form);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { setForm((f) => ({ ...f, branch: branch.id })); setApplied((a) => ({ ...a, branch: branch.id })); }, [branch.id]);

  useEffect(() => {
    setData(null); setError('');
    api(`/manage/branches/${applied.branch}/reports`, { query: { from: applied.from, to: applied.to } }).then(setData).catch((err) => setError(err.message));
  }, [applied]);

  function apply(e) {
    e.preventDefault();
    if (Number(form.branch) !== branch.id) setBranchId(Number(form.branch));
    setApplied({ ...form, branch: Number(form.branch) });
  }

  const t = data?.totals;
  const reportBranch = branches.find((b) => b.id === applied.branch) || branch;
  const maxPeak = data ? Math.max(1, ...data.peakTimes.map((p) => p.bookings)) : 1;

  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Reservation report</h1>
        <p className="lead">{reportBranch.name} branch · {dayMonthYear(applied.from)} – {dayMonthYear(applied.to)}</p>
      </div>

      <form className="row" onSubmit={apply} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 'var(--space-3)', alignItems: 'end' }}>
        <Select label="Branch" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}
          options={branches.map((b) => [b.id, branches.length > 1 ? `${b.restaurant.name} · ${b.name}` : b.name])} />
        <Field label="From">{(a) => <input className="input" type="date" {...a} value={form.from} max={form.to} onChange={(e) => setForm({ ...form, from: e.target.value })} />}</Field>
        <Field label="To">{(a) => <input className="input" type="date" {...a} value={form.to} min={form.from} onChange={(e) => setForm({ ...form, to: e.target.value })} />}</Field>
        <Button type="submit">Apply filters</Button>
      </form>

      {error && <Alert type="error">{error}</Alert>}
      {!data && !error && <Loading />}

      {data && (
        <>
          <div className="grid-4">
            <StatCard label="Reservations" value={t.bookings} note="Requests created" />
            <StatCard label="Confirmed or served" value={t.honoured} note="Includes seated and completed" />
            <StatCard label="Cancelled" value={t.cancelled} note={`${t.cancellationRate}% of reservations`} />
            <StatCard label="Table utilisation" value={`${Math.round(t.tableUtilisation)}%`} note="Booked minutes / bookable minutes" />
          </div>
          <div className="grid-2">
            <Card className="stack">
              <div>
                <h2 className="card-title">Peak booking times</h2>
                <p className="small muted">Reservations by requested start time · {TIMEZONE_LABEL}</p>
              </div>
              {data.peakTimes.length === 0 ? <Empty>No reservations in this period.</Empty> : (
                <div role="list">
                  {data.peakTimes.map((p) => (
                    <div className="hbar" key={p.time} role="listitem" aria-label={`${time12(p.time)}: ${p.bookings} reservations`}>
                      <span>{time12(p.time)}</span>
                      <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(p.bookings / maxPeak) * 85}%` }} /><span className="hbar-value">{p.bookings}</span></span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card className="stack">
              <h2 className="card-title">Current status breakdown</h2>
              <table className="table">
                <thead><tr><th>Status</th><th>Reservations</th></tr></thead>
                <tbody>{STATUS_ORDER.map((s) => <tr key={s}><td>{STATUS_LABEL[s]}</td><td>{data.byStatus[s]}</td></tr>)}</tbody>
              </table>
            </Card>
          </div>
          <p className="small muted">Peak times count every request by its requested start time. Utilisation compares committed table minutes (confirmed, seated, completed) with bookable minutes (service periods × active tables).</p>
        </>
      )}
    </div>
  );
}