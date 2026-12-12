import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { RESTAURANT_STATUS_LABEL } from '../../config/copy';
import { Alert, Button, Card, Dialog, Input, Loading, Select, StatusChip, Textarea, fieldErrorsOf } from '../../components/ui';

const chipFor = (r, b) => {
  if (r.status !== 'active') return { status: r.status === 'pending' ? 'pending' : 'suspended', label: RESTAURANT_STATUS_LABEL[r.status] };
  return b && !b.isActive ? { status: 'inactive', label: 'Branch inactive' } : { status: 'active', label: 'Active' };
};

// Restaurant registrations: restaurant, branch, status, edit (UI page 14)
export default function RegistrationsCard({ compact }) {
  const [list, setList] = useState(null);
  const [msg, setMsg] = useState({});
  const [dialog, setDialog] = useState(null); // { type: 'new' | 'edit' | 'branch', restaurant, branch }
  const [form, setForm] = useState({});
  const [err, setErr] = useState({});

  const load = useCallback(() => api('/admin/restaurants').then((d) => setList(d.data)).catch((e) => setMsg({ _: e.message })), []);
  useEffect(() => { load(); }, [load]);

  function open(type, restaurant, branch) {
    setErr({}); setDialog({ type, restaurant, branch });
    if (type === 'new') setForm({ name: '', cuisine: '', description: '', imageUrl: '', status: 'pending' });
    if (type === 'edit') setForm({ name: restaurant.name, cuisine: restaurant.cuisine || '', description: restaurant.description || '', imageUrl: restaurant.imageUrl || '', status: restaurant.status, branchActive: branch ? branch.isActive : true });
    if (type === 'branch') setForm({ name: '', address: '', city: '', phone: '' });
  }

  async function submit(e) {
    e.preventDefault();
    setErr({});
    const { type, restaurant, branch } = dialog;
    try {
      if (type === 'new') {
        const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
        await api('/admin/restaurants', { method: 'POST', body });
        setMsg({ ok: `${form.name} registered. Add a branch, then assign a manager in User accounts.` });
      } else if (type === 'edit') {
        await api(`/admin/restaurants/${restaurant.id}`, { method: 'PATCH', body: {
          name: form.name, cuisine: form.cuisine || null, description: form.description || null, imageUrl: form.imageUrl || null, status: form.status,
        } });
        if (branch && form.branchActive !== branch.isActive) await api(`/admin/branches/${branch.id}`, { method: 'PATCH', body: { isActive: form.branchActive } });
        setMsg({ ok: `${form.name} updated.` });
      } else {
        const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
        const d = await api(`/admin/restaurants/${restaurant.id}/branches`, { method: 'POST', body });
        setMsg({ ok: `Branch ${d.branch.name} added. Next: assign a manager, who sets opening hours and tables.` });
      }
      setDialog(null);
      load();
    } catch (error) { setErr({ _: error.message, ...fieldErrorsOf(error) }); }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const rows = list?.flatMap((r) => (r.branches.length ? r.branches.map((b) => ({ r, b })) : [{ r, b: null }])) || [];

  return (
    <Card title="Restaurant registrations" actions={<Button onClick={() => open('new')}>Add restaurant</Button>}>
      {msg.ok && <div style={{ marginBottom: 12 }}><Alert type="success">{msg.ok}</Alert></div>}
      {msg._ && <Alert type="error">{msg._}</Alert>}
      {!list && <Loading />}
      {list && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Restaurant</th><th>Branch</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {rows.map(({ r, b }) => {
                const chip = chipFor(r, b);
                return (
                  <tr key={`${r.id}-${b?.id || 'none'}`}>
                    <td>{r.name}</td>
                    <td>{b ? b.name : <span className="muted">No branch yet</span>}</td>
                    <td><StatusChip status={chip.status} label={chip.label} wide /></td>
                    <td className="row-center">
                      <button className="link-btn" onClick={() => open('edit', r, b)}>Edit registration</button>
                      {!compact && (!b || r.branches[r.branches.length - 1].id === b.id) && <button className="link-btn" onClick={() => open('branch', r)}>Add branch</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {dialog && (
        <Dialog title={dialog.type === 'new' ? 'Add restaurant' : dialog.type === 'edit' ? `Edit ${dialog.restaurant.name}` : `New branch · ${dialog.restaurant.name}`} onClose={() => setDialog(null)}>
          <form onSubmit={submit} className="stack" noValidate>
            {err._ && <Alert type="error">{err._}</Alert>}
            <Input label={dialog.type === 'branch' ? 'Branch name' : 'Restaurant name'} value={form.name} onChange={set('name')} error={err.name} />
            {dialog.type === 'branch' ? (
              <>
                <Input label="Address" value={form.address} onChange={set('address')} error={err.address} />
                <Input label="City" value={form.city} onChange={set('city')} error={err.city} />
                <Input label="Phone" value={form.phone} onChange={set('phone')} error={err.phone} />
              </>
            ) : (
              <>
                <Input label="Cuisine" value={form.cuisine} onChange={set('cuisine')} error={err.cuisine} />
                <Textarea label="Description" rows={2} value={form.description} onChange={set('description')} error={err.description} />
                <Input label="Photo address" type="url" value={form.imageUrl} onChange={set('imageUrl')} error={err.imageUrl} hint="Optional https:// link" />
                <Select label="Registration status" value={form.status} onChange={set('status')} hint="Pending and suspended restaurants are hidden from customers"
                  options={[['pending', 'Pending approval'], ['active', 'Active'], ...(dialog.type === 'edit' ? [['suspended', 'Suspended']] : [])]} />
                {dialog.type === 'edit' && dialog.branch && (
                  <label className="checkbox"><input type="checkbox" checked={form.branchActive} onChange={(e) => setForm({ ...form, branchActive: e.target.checked })} /> {dialog.branch.name} branch is active</label>
                )}
              </>
            )}
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </Dialog>
      )}
    </Card>
  );
}