import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useScope } from '../../layouts/OpsLayout';
import { STATUS_LABEL, TIMEZONE_LABEL } from '../../config/copy';
import { guests, longDate, minutes, time12 } from '../../utils/format';
import { Alert, Button, Card, Empty, Loading, StatusChip } from '../../components/ui';
import FilterBar from './FilterBar';
import ReasonDialog from './ReasonDialog';
import { ACTIONS } from './actions';
import { useServiceFilters } from './useServiceFilters';
import { useStatusActions } from './useStatusActions';

// Restaurant staff · Table schedule (UI page 9, FR-09)
export default function SchedulePage() {
  const { branchId } = useScope();
  const [filters, set, serviceChosen] = useServiceFilters();
  const [data, setData] = useState(null);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api(`/staff/branches/${branchId}/tables/schedule`, { query: { date: filters.date, service: filters.service } })
      .then((d) => { setData(d); setError(''); })
      .catch((err) => setError(err.message));
    api(`/staff/branches/${branchId}/reservations`, { query: { date: filters.date, service: filters.service, status: 'pending' } })
      .then((d) => setPending(d.data.length)).catch(() => {});
  }, [branchId, filters.date, filters.service]);

  useEffect(() => { setData(null); load(); const id = setInterval(load, 60000); return () => clearInterval(id); }, [load]);

  // Default to the service that is running now (or next), like the design's "Dinner"
  useEffect(() => {
    if (!data || serviceChosen || data.services.length < 2) return;
    const now = new Date().toTimeString().slice(0, 5);
    const current = data.services.find((s) => s.close > now) || data.services[data.services.length - 1];
    set({ service: current.name });
  }, [data, serviceChosen]); // eslint-disable-line react-hooks/exhaustive-deps

  const actions = useStatusActions(branchId, load);

  const q = filters.search.toLowerCase();
  const visible = (b) => (!filters.status || b.status === filters.status)
    && (!q || b.reference.toLowerCase().includes(q) || b.customer.name.toLowerCase().includes(q));
  const all = data?.tables.flatMap((t) => t.bookings) || [];
  const selected = all.find((b) => b.reference === filters.ref);

  const win = data?.window;
  const start = win ? minutes(win.open) : 0;
  const span = win ? Math.max(30, minutes(win.close) - start) : 1;
  const ticks = [];
  if (win) for (let m = start; m < start + span; m += 30) ticks.push(m);
  const pct = (m) => `${((m - start) / span) * 100}%`;
  const label = (m) => time12(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Table schedule</h1>
        <p className="lead">{longDate(filters.date)} · {filters.service ? `${filters.service} service` : 'All services'} · {TIMEZONE_LABEL}</p>
      </div>
      <FilterBar filters={filters} set={set} services={data?.services} />
      {actions.message && <Alert type="success">{actions.message}</Alert>}
      {(error || actions.error) && <Alert type="error">{error || actions.error}</Alert>}
      {pending > 0 && <Alert type="warning" title={`${pending} request${pending === 1 ? '' : 's'} awaiting a table`} inline><Link to={`/staff?date=${filters.date}&status=pending`}>Open reservations</Link></Alert>}
      {!data && !error && <Loading />}
      {data && !win && <Card><Empty>The branch is closed on {longDate(filters.date)}.</Empty></Card>}

      {data && win && (
        <div className="timeline" role="region" aria-label="Table schedule" tabIndex={0}>
          <div className="timeline-inner">
            <div className="tl-head">
              <div />
              <div className="tl-ticks">{ticks.map((m) => <span key={m} className="tl-tick" style={{ left: pct(m) }}>{label(m)}</span>)}</div>
            </div>
            {data.tables.filter((t) => t.isActive || t.bookings.length).map((t) => (
              <div className="tl-row" key={t.id}>
                <div className="tl-label">{t.label} · {t.capacity} seats{!t.isActive && <div className="xsmall muted">inactive</div>}</div>
                <div className="tl-track" style={{ backgroundSize: `${(30 / span) * 100}% 100%` }}>
                  {t.bookings.filter(visible).map((b) => {
                    const s = Math.max(minutes(b.time), start);
                    const e = Math.min(minutes(b.endTime), start + span);
                    if (e <= start || s >= start + span) return null;
                    return (
                      <button key={b.reference} className={`tl-bar ${b.status} ${b.reference === filters.ref ? 'is-selected' : ''}`}
                        style={{ left: pct(s), width: `calc(${((e - s) / span) * 100}% - 6px)` }}
                        onClick={() => set({ ref: b.reference })}
                        aria-label={`${b.reference}, ${STATUS_LABEL[b.status]}, ${b.customer.name}, ${time12(b.time)} to ${time12(b.endTime)}`}>
                        {b.reference} · {STATUS_LABEL[b.status]}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <Card>
          <div className="spread" style={{ alignItems: 'flex-start' }}>
            <div className="stack" style={{ minWidth: 260 }}>
              <h2 className="card-title" style={{ fontSize: 'var(--text-xl)' }}>{selected.reference} · Table {selected.table}</h2>
              <p>{selected.customer.name} · {guests(selected.partySize)} · {time12(selected.time)}–{time12(selected.endTime)}</p>
              <div><StatusChip status={selected.status} wide /></div>
            </div>
            <div className="row-center" style={{ maxWidth: 360 }}>
              {(ACTIONS[selected.status] || []).map((a) => (
                <Button key={a.to} variant={a.variant} onClick={() => actions.run(selected, a)} disabled={actions.busy}>{a.label}</Button>
              ))}
              {!ACTIONS[selected.status] && <span className="muted small">No further actions for a {STATUS_LABEL[selected.status].toLowerCase()} booking.</span>}
            </div>
          </div>
        </Card>
      )}

      {actions.reasonFor && (
        <ReasonDialog reservation={actions.reasonFor.reservation} action={actions.reasonFor.action}
          onClose={() => actions.setReasonFor(null)}
          onSubmit={(reason) => actions.change(actions.reasonFor.reservation, actions.reasonFor.action.to, { reason })} />
      )}
    </div>
  );
}