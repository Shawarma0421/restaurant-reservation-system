import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { DAY_LONG, WEEK_ORDER, shortDate, time12 } from '../../utils/format';
import { Alert, Button, Card, Dialog, Loading } from '../../components/ui';

// Named service periods per weekday, with a preview of affected bookings before saving (UI page 10)
export default function HoursTab({ branchId }) {
  const [hours, setHours] = useState(null); // { 0: [{name, open, close}], ... }
  const [msg, setMsg] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/manage/branches/${branchId}`).then((d) => {
      const byDay = {};
      for (let i = 0; i < 7; i++) byDay[i] = [];
      d.hours.forEach((h) => byDay[h.dayOfWeek].push({ name: h.name, open: h.open, close: h.close }));
      setHours(byDay);
    }).catch((err) => setMsg({ _: err.message }));
  }, [branchId]);

  const update = (day, fn) => setHours({ ...hours, [day]: fn(hours[day]) });
  const list = () => Object.entries(hours).flatMap(([d, ps]) => ps.map((p) => ({ dayOfWeek: Number(d), ...p })));
  const errText = (err) => (err.details?.length ? `${err.message}: ${err.details.map((x) => x.message).join('; ')}` : err.message);

  async function check() {
    setBusy(true); setMsg({});
    try {
      const d = await api(`/manage/branches/${branchId}/hours`, { method: 'PUT', body: { hours: list(), dryRun: true } });
      if (d.affectedReservations.length) setPreview(d.affectedReservations);
      else await save();
    } catch (err) { setMsg({ _: errText(err) }); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true);
    try {
      const d = await api(`/manage/branches/${branchId}/hours`, { method: 'PUT', body: { hours: list() } });
      setPreview(null);
      setMsg({ ok: d.warning || 'Opening hours and services saved.' });
    } catch (err) { setMsg({ _: errText(err) }); }
    finally { setBusy(false); }
  }

  if (!hours) return msg._ ? <Alert type="error">{msg._}</Alert> : <Loading />;

  return (
    <div className="stack">
      {msg.ok && <Alert type="success">{msg.ok}</Alert>}
      {msg._ && <Alert type="error">{msg._}</Alert>}
      <Card className="card-flush">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th style={{ width: 130 }}>Day</th><th>Bookable services</th><th style={{ width: 230 }} /></tr></thead>
            <tbody>
              {WEEK_ORDER.map((day) => (
                <tr key={day}>
                  <td className="strong">{DAY_LONG[day]}</td>
                  <td>
                    {hours[day].length === 0 && <span className="muted">Closed</span>}
                    {hours[day].map((p, i) => (
                      <div key={i} className="row-center" style={{ marginBottom: 6, flexWrap: 'nowrap' }}>
                        <input className="input" style={{ width: 120 }} aria-label={`${DAY_LONG[day]} service name`} value={p.name}
                          onChange={(e) => update(day, (ps) => ps.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                        <input className="input" type="time" style={{ width: 130 }} aria-label={`${DAY_LONG[day]} ${p.name} opens`} value={p.open}
                          onChange={(e) => update(day, (ps) => ps.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)))} />
                        <span>to</span>
                        <input className="input" type="time" style={{ width: 130 }} aria-label={`${DAY_LONG[day]} ${p.name} closes`} value={p.close}
                          onChange={(e) => update(day, (ps) => ps.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)))} />
                        <Button size="sm" variant="secondary" aria-label={`Remove ${p.name}`} onClick={() => update(day, (ps) => ps.filter((_, j) => j !== i))}>✕</Button>
                      </div>
                    ))}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div className="row-center" style={{ justifyContent: 'flex-end' }}>
                      <Button size="sm" variant="secondary" onClick={() => update(day, (ps) => [...ps, { name: ps.length ? 'Dinner' : 'Lunch', open: ps.length ? '18:00' : '12:00', close: ps.length ? '22:00' : '15:00' }])}>+ Service</Button>
                      {hours[day].length > 0 && (
                        <Button size="sm" variant="secondary" onClick={() => { const n = {}; for (let i = 0; i < 7; i++) n[i] = hours[day].map((p) => ({ ...p })); setHours(n); }}>Copy to all</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div><Button onClick={check} disabled={busy}>{busy ? 'Checking…' : 'Save hours & services'}</Button></div>

      {preview && (
        <Dialog title="Review affected reservations" onClose={() => setPreview(null)}
          actions={<><Button variant="secondary" onClick={() => setPreview(null)}>Keep editing</Button><Button onClick={save} disabled={busy}>Save anyway</Button></>}>
          <p>{preview.length} upcoming booking{preview.length === 1 ? '' : 's'} would fall outside the new hours. They will not be cancelled automatically — contact these guests after saving.</p>
          <table className="table" style={{ marginTop: 12 }}>
            <thead><tr><th>Reference</th><th>Guest</th><th>When</th><th>Status</th></tr></thead>
            <tbody>{preview.map((r) => <tr key={r.reference}><td>{r.reference}</td><td>{r.customer}</td><td>{shortDate(r.date)} · {time12(r.time)}</td><td>{r.status}</td></tr>)}</tbody>
          </table>
        </Dialog>
      )}
    </div>
  );
}