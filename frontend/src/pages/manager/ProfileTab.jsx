import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { photo } from '../../utils/format';
import { Alert, Button, Card, Dialog, Input, KV, Loading, Textarea, fieldErrorsOf } from '../../components/ui';

// Restaurant profile and branch details (UI page 11)
export default function ProfileTab({ branchId }) {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState({});
  const [dialog, setDialog] = useState(null); // 'restaurant' | 'branch'
  const [form, setForm] = useState({});
  const [err, setErr] = useState({});

  const load = () => api(`/manage/branches/${branchId}`).then(setData).catch((e) => setMsg({ _: e.message }));
  useEffect(() => { load(); }, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps

  function open(which) {
    setErr({});
    setDialog(which);
    const r = data.restaurant; const b = data.branch;
    setForm(which === 'restaurant'
      ? { name: r.name, cuisine: r.cuisine || '', description: r.description || '', imageUrl: r.imageUrl || '' }
      : { name: b.name, address: b.address || '', city: b.city || '', phone: b.phone || '' });
  }

  async function save(e) {
    e.preventDefault();
    setErr({});
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || (k === 'name' ? v : null)]));
    try {
      if (dialog === 'restaurant') await api(`/manage/branches/${branchId}/restaurant`, { method: 'PATCH', body: clean });
      else await api(`/manage/branches/${branchId}`, { method: 'PATCH', body: clean });
      setMsg({ ok: 'Profile saved. Customers see the change straight away.' });
      setDialog(null);
      load();
    } catch (error) { setErr({ _: error.message, ...fieldErrorsOf(error) }); }
  }

  if (!data) return msg._ ? <Alert type="error">{msg._}</Alert> : <Loading />;
  const r = data.restaurant; const b = data.branch;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="stack">
      {msg.ok && <Alert type="success">{msg.ok}</Alert>}
      <div className="grid-2">
        <Card className="stack">
          <h2 className="card-title">Restaurant profile</h2>
          {r.imageUrl && <img src={photo(r.imageUrl, 700)} alt="" style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: 'var(--radius-md)' }} />}
          <KV rows={[['Name', r.name], ['Location', `${b.name}, ${b.city || ''}`], ['Cuisine', r.cuisine || '—'], ['Description', r.description || '—']]} />
          <div><Button variant="secondary" onClick={() => open('restaurant')}>Edit profile</Button></div>
        </Card>
        <Card className="stack">
          <h2 className="card-title">Branch details</h2>
          <KV rows={[['Branch', b.name], ['Address', b.address || '—'], ['City', b.city || '—'], ['Phone', b.phone || '—']]} />
          <div><Button variant="secondary" onClick={() => open('branch')}>Edit branch details</Button></div>
        </Card>
      </div>

      {dialog && (
        <Dialog title={dialog === 'restaurant' ? 'Edit restaurant profile' : 'Edit branch details'} onClose={() => setDialog(null)}>
          <form onSubmit={save} className="stack" noValidate>
            {err._ && <Alert type="error">{err._}</Alert>}
            {dialog === 'restaurant' ? (
              <>
                <Input label="Restaurant name" value={form.name} onChange={set('name')} error={err.name} />
                <Input label="Cuisine" value={form.cuisine} onChange={set('cuisine')} error={err.cuisine} />
                <Textarea label="Description" rows={3} value={form.description} onChange={set('description')} error={err.description} />
                <Input label="Photo address" type="url" value={form.imageUrl} onChange={set('imageUrl')} error={err.imageUrl} hint="A full https:// link to a landscape photo" />
              </>
            ) : (
              <>
                <Input label="Branch name" value={form.name} onChange={set('name')} error={err.name} />
                <Input label="Address" value={form.address} onChange={set('address')} error={err.address} />
                <Input label="City" value={form.city} onChange={set('city')} error={err.city} />
                <Input label="Phone" value={form.phone} onChange={set('phone')} error={err.phone} />
              </>
            )}
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit">Save</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}