import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { Alert, Button, Card, Dialog, Input, Loading, StatusChip, fieldErrorsOf } from '../../components/ui';

const SUGGESTED_AREAS = ['Main dining room', 'Window', 'Outdoor terrace', 'Private room', 'Bar'];

// Table inventory: IDs, seating capacity, active status (UI page 11, US-11)
export default function TablesTab({ branchId }) {
  const [tables, setTables] = useState(null);
  const [msg, setMsg] = useState({});
  const [edit, setEdit] = useState(null); // { id?, label, capacity, isActive }
  const [err, setErr] = useState({});

  const load = useCallback(() => api(`/manage/branches/${branchId}/tables`).then((d) => setTables(d.data)).catch((e) => setMsg({ _: e.message })), [branchId]);
  useEffect(() => { load(); }, [load]);

  async function save(e) {
    e.preventDefault();
    setErr({});
    const body = { label: edit.label.trim(), capacity: Number(edit.capacity), area: (edit.area || '').trim() || 'Main dining room' };
    try {
      if (edit.id) await api(`/manage/branches/${branchId}/tables/${edit.id}`, { method: 'PATCH', body: { ...body, isActive: edit.isActive } });
      else await api(`/manage/branches/${branchId}/tables`, { method: 'POST', body });
      setMsg({ ok: `Table ${body.label} saved.` });
      setEdit(null);
      load();
    } catch (error) {
      const refs = error.details?.filter((d) => d.field === 'reference').map((d) => d.message);
      setErr({ _: refs?.length ? `${error.message} ${refs.join(', ')}` : error.message, ...fieldErrorsOf(error) });
    }
  }

  if (!tables) return msg._ ? <Alert type="error">{msg._}</Alert> : <Loading />;
  const active = tables.filter((t) => t.isActive);

  return (
    <div className="split">
      <Card title="Tables" actions={<Button onClick={() => { setErr({}); setEdit({ label: '', capacity: 4, area: 'Main dining room', isActive: true }); }}>Add table</Button>}>
        {msg.ok && <div style={{ marginBottom: 12 }}><Alert type="success">{msg.ok}</Alert></div>}
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Table</th><th>Seating area</th><th>Seats</th><th>Status</th><th>Upcoming</th><th>Action</th></tr></thead>
            <tbody>
              {tables.map((t) => (
                <tr key={t.id}>
                  <td>{t.label}</td>
                  <td>{t.area}</td>
                  <td>{t.capacity}</td>
                  <td><StatusChip status={t.isActive ? 'active' : 'inactive'} label={t.isActive ? 'Active' : 'Inactive'} wide /></td>
                  <td>{t.upcomingBookings}</td>
                  <td><button className="link-btn" onClick={() => { setErr({}); setEdit({ ...t }); }}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="stack">
        <h2 className="card-title">Capacity</h2>
        <p>{active.length} active tables · {active.reduce((s, t) => s + t.capacity, 0)} seats</p>
        <div className="kv">
          {[...new Set(active.map((t) => t.area))].sort().map((a) => {
            const inArea = active.filter((t) => t.area === a);
            return <div className="kv-row" key={a}><span className="kv-key">{a}</span><span className="kv-val">{inArea.length} table{inArea.length === 1 ? '' : 's'} · {inArea.reduce((s, t) => s + t.capacity, 0)} seats</span></div>;
          })}
        </div>
        <p className="small muted">Customers can choose a seating area when they book and see how many tables are left in it.</p>
        <Alert type="info">A table with upcoming confirmed bookings cannot be made smaller or deactivated until those bookings are moved (Reservations → select a booking → Move to table).</Alert>
      </Card>

      {edit && (
        <Dialog title={edit.id ? `Edit table ${edit.label}` : 'Add table'} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="stack" noValidate>
            {err._ && <Alert type="error">{err._}</Alert>}
            <Input label="Table ID" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} error={err.label} placeholder="e.g. T09" />
            <Input label="Seating capacity" type="number" min="1" max="50" value={edit.capacity} onChange={(e) => setEdit({ ...edit, capacity: e.target.value })} error={err.capacity} />
            <Input label="Seating area" list="area-suggestions" value={edit.area || ''} onChange={(e) => setEdit({ ...edit, area: e.target.value })} error={err.area}
              hint="Pick one or type a new area, e.g. Rooftop" />
            <datalist id="area-suggestions">
              {[...new Set([...SUGGESTED_AREAS, ...tables.map((t) => t.area)])].map((a) => <option key={a} value={a} />)}
            </datalist>
            {edit.id && (
              <label className="checkbox"><input type="checkbox" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} /> Active (bookable)</label>
            )}
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
              <Button type="submit" disabled={!edit.label.trim()}>Save table</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}