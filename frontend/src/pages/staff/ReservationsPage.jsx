import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useScope } from '../../layouts/OpsLayout';
import { TIMEZONE_LABEL } from '../../config/copy';
import { isoDate, longDate, shiftDate, shortDate, time12 } from '../../utils/format';
import { Alert, Button, Card, Empty, Loading, StatCard, StatusChip } from '../../components/ui';
import FilterBar from './FilterBar';
import ReasonDialog from './ReasonDialog';
import ReservationPanel from './ReservationPanel';
import { useServiceFilters } from './useServiceFilters';
import { useStatusActions } from './useStatusActions';

// Restaurant staff · Reservations (UI page 8, FR-09, US-09/10)
export default function ReservationsPage() {
  const { branchId } = useScope();
  const [filters, set] = useServiceFilters();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    return api(`/staff/branches/${branchId}/reservations`, { query: { date: filters.date, service: filters.service, status: filters.status, search: filters.search, upcoming: filters.upcoming ? '1' : undefined } })
      .then((d) => { setData(d); setError(''); })
      .catch((err) => setError(err.message));
  }, [branchId, filters.date, filters.service, filters.status, filters.search, filters.upcoming]);

  // Refresh every minute so new online requests appear
  // The old list stays (dimmed) while new filters load, instead of blanking and jumping
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setLoading(true);
    Promise.resolve(load()).finally(() => setLoading(false));
    const id = setInterval(load, 60000);
    return () => clearInterval(id);
  }, [load]);

  const actions = useStatusActions(branchId, load);
  const selected = data?.data.find((r) => r.reference === filters.ref) || data?.data[0];

  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Reservations</h1>
        <p className="lead">{filters.upcoming ? 'All upcoming bookings, from today' : longDate(filters.date)} · {filters.service ? `${filters.service} service` : 'All services'} · {TIMEZONE_LABEL}</p>
      </div>

      {data && !filters.upcoming && (
        <div className="grid-3">
          <StatCard label="Pending" value={data.counts.pending} note="Awaiting decision" />
          <StatCard label="Confirmed" value={data.counts.confirmed} note="Upcoming check-ins" />
          <StatCard label="Seated" value={data.counts.seated} note="At their tables" />
        </div>
      )}

      {/* Reservations are listed one service date at a time: step between days here */}
      <div className="row-center" role="group" aria-label="Change day">
        <button type="button" className={`pill ${filters.upcoming ? 'active' : ''}`} aria-pressed={filters.upcoming} onClick={() => set({ upcoming: filters.upcoming ? '' : '1', ref: '' })}>Upcoming (all dates)</button>
        <Button variant="secondary" size="sm" onClick={() => set({ date: shiftDate(filters.date, -1), upcoming: '', ref: '' })} aria-label="Previous day">← Previous day</Button>
        <button type="button" className={`pill ${!filters.upcoming && filters.date === isoDate(0) ? 'active' : ''}`} onClick={() => set({ date: isoDate(0), upcoming: '', ref: '' })}>Today</button>
        <button type="button" className={`pill ${!filters.upcoming && filters.date === isoDate(1) ? 'active' : ''}`} onClick={() => set({ date: isoDate(1), upcoming: '', ref: '' })}>Tomorrow</button>
        <Button variant="secondary" size="sm" onClick={() => set({ date: shiftDate(filters.date, 1), upcoming: '', ref: '' })} aria-label="Next day">Next day →</Button>
      </div>

      <FilterBar filters={filters} set={set} services={data?.services} />

      {actions.message && <Alert type="success">{actions.message}</Alert>}
      {error && <Alert type="error">{error}</Alert>}
      {!data && !error && <Loading />}

      {data && (
        <div className={`split-wide ${loading ? 'is-refreshing' : ''}`}>
          <Card className="card-flush">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Reference</th><th>Guest</th>{filters.upcoming && <th>Date</th>}<th>Time</th><th>Party</th><th>Table</th><th>Status</th></tr></thead>
                <tbody>
                  {data.data.map((r) => (
                    <tr key={r.id} className={`clickable ${r.reference === selected?.reference ? 'is-selected' : ''}`}
                      onClick={() => set({ ref: r.reference })} onKeyDown={(e) => e.key === 'Enter' && set({ ref: r.reference })} tabIndex={0}
                      aria-selected={r.reference === selected?.reference}>
                      <td>{r.reference}</td>
                      <td>{r.customer.name}</td>
                      {filters.upcoming && <td>{shortDate(r.date)}</td>}
                      <td>{time12(r.time)}</td>
                      <td>{r.partySize}</td>
                      <td>{r.table || '—'}{(r.tableArea || r.seatingArea) && <div className="xsmall muted">{r.tableArea || `${r.seatingArea} (asked)`}</div>}</td>
                      <td><StatusChip status={r.status} wide /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.data.length === 0 && (
                <Empty>
                  {filters.upcoming
                    ? <>No upcoming reservations at this branch{filters.status || filters.service || filters.search ? ' with these filters' : ''}. Check the branch selected at the top.</>
                    : <>No reservations at this branch for {longDate(filters.date)}{filters.status || filters.service || filters.search ? ' with these filters' : ''}.
                      <br />Click <b>Upcoming (all dates)</b> to see every booking from today onwards.</>}
                </Empty>
              )}
            </div>
          </Card>
          {selected && <ReservationPanel branchId={branchId} reference={selected.reference} actions={actions} />}
        </div>
      )}

      {actions.reasonFor && (
        <ReasonDialog reservation={actions.reasonFor.reservation} action={actions.reasonFor.action}
          onClose={() => actions.setReasonFor(null)}
          onSubmit={(reason) => actions.change(actions.reasonFor.reservation, actions.reasonFor.action.to, { reason })} />
      )}
    </div>
  );
}