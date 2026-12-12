import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Alert, Field, Loading, Modal } from '../../components/ui';

// Branch staff accounts (report 2.4: managers manage their branch staff)
export default function StaffTab({ branchId }) {
  const { user } = useAuth();
  const [staff, setStaff] = useState(null);
  const [msg, setMsg] = useState({});
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [errors, setErrors] = useState({});

  const load = useCallback(() => {
    api(`/manage/branches/${branchId}/staff`).then((d) => setStaff(d.data)).catch((err) => setMsg({ error: err.message }));
  }, [branchId]);
  useEffect(load, [load]);

  async function create(e) {
    e.preventDefault();
    setErrors({});
    try {
      const body = { ...form };
      if (!body.phone) delete body.phone;
      const d = await api(`/manage/branches/${branchId}/staff`, { method: 'POST', body });
      setMsg({ success: `Account created for ${d.user.fullName}. Share the email and password with them.` });
      setAdding(false);
      setForm({ fullName: '', email: '', phone: '', password: '' });
      load();
    } catch (err) {
      setErrors({ _: err.message, ...(err.fieldErrors ? err.fieldErrors() : {}) });
    }
  }

  async function remove(person) {
    if (!window.confirm(`Remove ${person.fullName} from this branch? Their account is kept but they lose access to this branch.`)) return;
    setMsg({});
    try {
      await api(`/manage/branches/${branchId}/staff/${person.id}`, { method: 'DELETE' });
      setMsg({ success: `${person.fullName} removed from the branch` });
      load();
    } catch (err) { setMsg({ error: err.message }); }
  }

  if (!staff) return msg.error ? <Alert>{msg.error}</Alert> : <Loading />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="stack">
      <div className="spread">
        <p className="muted" style={{ margin: 0 }}>{staff.length} people work at this branch</p>
        <button className="btn" onClick={() => { setAdding(true); setErrors({}); }}>+ Add staff member</button>
      </div>
      <Alert type="success">{msg.success}</Alert>
      <Alert>{msg.error}</Alert>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id}>
                <td><b>{s.fullName}</b>{s.id === user.id && <span className="muted small"> (you)</span>}</td>
                <td>{s.email}</td>
                <td>{s.phone || '—'}</td>
                <td style={{ textTransform: 'capitalize' }}>{s.role}</td>
                <td>{s.isActive ? 'Active' : 'Suspended'}</td>
                <td>
                  {s.id !== user.id && (s.role === 'staff' || user.role === 'admin') && (
                    <button className="btn btn-secondary btn-sm" onClick={() => remove(s)}>Remove</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {adding && (
        <Modal title="Add staff member" onClose={() => setAdding(false)}>
          <Alert>{errors._}</Alert>
          <form onSubmit={create} noValidate>
            <Field label="Full name" error={errors.fullName}><input value={form.fullName} onChange={set('fullName')} /></Field>
            <Field label="Email" error={errors.email}><input type="email" value={form.email} onChange={set('email')} /></Field>
            <Field label="Phone (optional)" error={errors.phone}><input value={form.phone} onChange={set('phone')} /></Field>
            <Field label="Temporary password" error={errors.password} hint="At least 8 characters, with a letter and a number. They can change it in My Profile.">
              <input type="text" value={form.password} onChange={set('password')} autoComplete="new-password" />
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setAdding(false)}>Cancel</button>
              <button className="btn">Create account</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}