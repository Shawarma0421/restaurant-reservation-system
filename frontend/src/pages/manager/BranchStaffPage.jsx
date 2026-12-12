import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useScope } from '../../layouts/OpsLayout';
import { ROLE_LABEL } from '../../config/copy';
import { Alert, Button, Card, Dialog, Empty, Input, Loading, PasswordInput, StatusChip, fieldErrorsOf } from '../../components/ui';

// Restaurant manager · Branch staff assignments (UI page 11)
export default function BranchStaffPage() {
  const { user } = useAuth();
  const { branch } = useScope();
  const [staff, setStaff] = useState(null);
  const [msg, setMsg] = useState({});
  const [dialog, setDialog] = useState(null); // 'create' | 'assign' | { remove: person }
  const [form, setForm] = useState({});
  const [err, setErr] = useState({});

  const load = useCallback(() => api(`/manage/branches/${branch.id}/staff`).then((d) => setStaff(d.data)).catch((e) => setMsg({ _: e.message })), [branch.id]);
  useEffect(() => { setStaff(null); load(); }, [load]);

  function open(which) {
    setErr({}); setDialog(which);
    setForm(which === 'create' ? { fullName: '', email: '', phone: '', password: '' } : { email: '' });
  }

  async function submit(e) {
    e.preventDefault();
    setErr({});
    try {
      if (dialog === 'create') {
        const body = { ...form }; if (!body.phone) delete body.phone;
        const d = await api(`/manage/branches/${branch.id}/staff`, { method: 'POST', body });
        setMsg({ ok: `Account created for ${d.user.fullName}. Share the email and temporary password with them.` });
      } else {
        const d = await api(`/manage/branches/${branch.id}/staff/assign`, { method: 'POST', body: form });
        setMsg({ ok: d.message });
      }
      setDialog(null);
      load();
    } catch (error) { setErr({ _: error.message, ...fieldErrorsOf(error) }); }
  }

  async function remove(person) {
    try {
      await api(`/manage/branches/${branch.id}/staff/${person.id}`, { method: 'DELETE' });
      setMsg({ ok: `${person.fullName} no longer has access to ${branch.name}.` });
      setDialog(null);
      load();
    } catch (error) { setErr({ _: error.message }); }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="stack-lg">
      <div>
        <h1 className="ops-title">Branch staff</h1>
        <p className="lead">People who can serve and manage {branch.restaurant.name} · {branch.name}. Platform role changes are handled by administrators.</p>
      </div>
      {msg.ok && <Alert type="success">{msg.ok}</Alert>}
      {msg._ && <Alert type="error">{msg._}</Alert>}

      <Card title="Branch staff" actions={<div className="row-center"><Button variant="secondary" onClick={() => open('assign')}>Assign existing staff</Button><Button onClick={() => open('create')}>Add staff account</Button></div>}>
        {!staff && <Loading />}
        {staff?.length === 0 && <Empty>No one is assigned to this branch yet.</Empty>}
        {staff?.length > 0 && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>User</th><th>Email</th><th>Assignment</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td>{s.fullName}{s.id === user.id && <span className="muted"> (you)</span>}</td>
                    <td>{s.email}</td>
                    <td>{branch.name} · {ROLE_LABEL[s.role].replace('Restaurant ', '')}</td>
                    <td><StatusChip status={s.isActive ? 'active' : 'suspended'} label={s.isActive ? 'Active' : 'Suspended'} /></td>
                    <td>{s.id !== user.id && (s.role === 'staff' || user.role === 'admin') && <button className="link-btn" onClick={() => { setErr({}); setDialog({ remove: s }); }}>Remove</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {(dialog === 'create' || dialog === 'assign') && (
        <Dialog title={dialog === 'create' ? 'Add staff account' : 'Assign existing staff'} onClose={() => setDialog(null)}>
          <form onSubmit={submit} className="stack" noValidate>
            {err._ && <Alert type="error">{err._}</Alert>}
            {dialog === 'create' ? (
              <>
                <Input label="Full name" value={form.fullName} onChange={set('fullName')} error={err.fullName} />
                <Input label="Email address" type="email" value={form.email} onChange={set('email')} error={err.email} />
                <Input label="Phone number" value={form.phone} onChange={set('phone')} error={err.phone} hint="Optional" />
                <PasswordInput label="Temporary password" value={form.password} onChange={set('password')} error={err.password} hint="They can change it in Profile after signing in" />
              </>
            ) : (
              <Input label="Staff member's email" type="email" value={form.email} onChange={set('email')} error={err.email} hint="The person must already have a Restaurant Staff account" />
            )}
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit">{dialog === 'create' ? 'Create account' : 'Assign to branch'}</Button>
            </div>
          </form>
        </Dialog>
      )}

      {dialog?.remove && (
        <Dialog title={`Remove ${dialog.remove.fullName}?`} onClose={() => setDialog(null)}
          actions={<><Button variant="secondary" onClick={() => setDialog(null)}>Keep</Button><Button variant="danger" onClick={() => remove(dialog.remove)}>Remove from branch</Button></>}>
          {err._ && <Alert type="error">{err._}</Alert>}
          <p>Their account is kept, but they lose access to {branch.name}. Their past actions stay in the history.</p>
        </Dialog>
      )}
    </div>
  );
}