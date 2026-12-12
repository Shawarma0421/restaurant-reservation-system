import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../config/copy';
import { Alert, Button, Card, Dialog, Empty, Field, Input, Loading, PasswordInput, Select, StatusChip, Textarea, fieldErrorsOf } from '../../components/ui';
import { useBranchOptions } from './useBranchOptions';

const BRANCH_ROLES = ['staff', 'manager'];
const scopeOf = (u) => (u.role === 'customer' ? 'Own account' : u.role === 'admin' ? 'Platform' : u.branches.map((b) => b.name).join(', ') || 'No branch');

function BranchChecklist({ options, value, onChange }) {
  return (
    <Field label="Branch scope">
      {() => (
        <div className="check-list" role="group" aria-label="Branch scope">
          {options.map((o) => (
            <label key={o.id} className="checkbox">
              <input type="checkbox" checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />
              {o.label}
            </label>
          ))}
        </div>
      )}
    </Field>
  );
}

// System administrator · User accounts (UI page 13, US-14)
export default function UsersPage() {
  const { user: me } = useAuth();
  const branchOptions = useBranchOptions();
  const [form, setForm] = useState({ search: '', role: '', status: '' });
  const [filters, setFilters] = useState({ ...form, page: 1 });
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [edit, setEdit] = useState(null);
  const [msg, setMsg] = useState({});
  const [dialog, setDialog] = useState(null); // 'suspend' | 'create'
  const [dForm, setDForm] = useState({});
  const [dErr, setDErr] = useState({});

  const load = useCallback(() => api('/admin/users', { query: { ...filters, limit: 20 } }).then(setData).catch((e) => setMsg({ _: e.message })), [filters]);
  useEffect(() => { load(); }, [load]);

  const selected = data?.data.find((u) => u.id === selectedId) || data?.data[0];
  useEffect(() => {
    if (selected) setEdit({ role: selected.role, branchIds: selected.branches.map((b) => b.id) });
  }, [selected?.id, selected?.role, selected?.branches.length]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveRole() {
    setMsg({});
    try {
      if (edit.role !== selected.role) await api(`/admin/users/${selected.id}`, { method: 'PATCH', body: { role: edit.role } });
      if (BRANCH_ROLES.includes(edit.role)) await api(`/admin/users/${selected.id}/branches`, { method: 'PUT', body: { branchIds: edit.branchIds } });
      setMsg({ ok: `${selected.fullName} is now ${ROLE_LABEL[edit.role]}${BRANCH_ROLES.includes(edit.role) ? ` for ${edit.branchIds.length} branch(es)` : ''}.` });
      load();
    } catch (e) { setMsg({ _: e.message }); }
  }

  async function setActive(isActive, reason) {
    await api(`/admin/users/${selected.id}`, { method: 'PATCH', body: { isActive, ...(reason && { reason }) } });
    setMsg({ ok: `${selected.fullName} ${isActive ? 'reactivated' : 'suspended'}.` });
    setDialog(null);
    load();
  }

  async function submitDialog(e) {
    e.preventDefault();
    setDErr({});
    try {
      if (dialog === 'suspend') {
        if ((dForm.reason || '').trim().length < 3) { setDErr({ reason: 'Give a reason for suspending this account' }); return; }
        await setActive(false, dForm.reason.trim());
      } else {
        const body = { ...dForm, branchIds: BRANCH_ROLES.includes(dForm.role) ? dForm.branchIds : [] };
        if (!body.phone) delete body.phone;
        const d = await api('/admin/users', { method: 'POST', body });
        setMsg({ ok: `Account created for ${d.user.fullName} (${ROLE_LABEL[d.user.role]}).` });
        setDialog(null);
        setSelectedId(d.user.id);
        load();
      }
    } catch (err) { setDErr({ _: err.message, ...fieldErrorsOf(err) }); }
  }

  return (
    <div className="stack-lg">
      <div className="spread">
        <div>
          <h1 className="ops-title">User accounts</h1>
          <p className="lead">Review account status, assign roles and manage access.</p>
        </div>
        <Button onClick={() => { setDErr({}); setDForm({ fullName: '', email: '', phone: '', password: '', role: 'staff', branchIds: [] }); setDialog('create'); }}>Add user</Button>
      </div>

      <form className="filters" onSubmit={(e) => { e.preventDefault(); setFilters({ ...form, page: 1 }); }}>
        <Input label="Search" placeholder="Name or email address" value={form.search} onChange={(e) => setForm({ ...form, search: e.target.value })} />
        <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} options={[['', 'All roles'], ...Object.entries(ROLE_LABEL)]} />
        <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} options={[['', 'All statuses'], ['active', 'Active'], ['suspended', 'Suspended']]} />
        <Button type="submit">Apply filters</Button>
      </form>

      {msg.ok && <Alert type="success">{msg.ok}</Alert>}
      {msg._ && <Alert type="error">{msg._}</Alert>}
      {!data && !msg._ && <Loading />}

      {data && (
        <div className="split-wide">
          <Card className="card-flush">
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>User</th><th>Role</th><th>Scope</th><th>Status</th></tr></thead>
                <tbody>
                  {data.data.map((u) => (
                    <tr key={u.id} className={`clickable ${u.id === selected?.id ? 'is-selected' : ''}`} tabIndex={0}
                      onClick={() => setSelectedId(u.id)} onKeyDown={(e) => e.key === 'Enter' && setSelectedId(u.id)}>
                      <td>{u.fullName}{u.id === me.id && <span className="muted"> (you)</span>}</td>
                      <td>{ROLE_LABEL[u.role]}</td>
                      <td>{scopeOf(u)}</td>
                      <td><StatusChip status={u.isActive ? 'active' : 'suspended'} label={u.isActive ? 'Active' : 'Suspended'} wide /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.data.length === 0 && <Empty>No accounts match these filters.</Empty>}
            </div>
            {data.pagination.totalPages > 1 && (
              <div className="row-center" style={{ justifyContent: 'center', padding: 12 }}>
                <Button size="sm" variant="secondary" disabled={filters.page <= 1} onClick={() => setFilters({ ...filters, page: filters.page - 1 })}>Previous</Button>
                <span className="small">Page {filters.page} of {data.pagination.totalPages}</span>
                <Button size="sm" variant="secondary" disabled={filters.page >= data.pagination.totalPages} onClick={() => setFilters({ ...filters, page: filters.page + 1 })}>Next</Button>
              </div>
            )}
          </Card>

          {selected && edit && (
            <Card className="stack sticky-panel">
              <div>
                <h2 className="card-title" style={{ fontSize: 'var(--text-xl)' }}>{selected.fullName}</h2>
                <p className="small muted">{selected.email}</p>
              </div>
              {selected.id === me.id ? (
                <Alert type="info">This is your account. Another administrator must change your role or status.</Alert>
              ) : (
                <>
                  <Select label="Assigned role" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })} options={Object.entries(ROLE_LABEL)} />
                  {BRANCH_ROLES.includes(edit.role) && <BranchChecklist options={branchOptions} value={edit.branchIds} onChange={(ids) => setEdit({ ...edit, branchIds: ids })} />}
                  <div className="row-center">
                    <Button onClick={saveRole} disabled={BRANCH_ROLES.includes(edit.role) && edit.branchIds.length === 0}>Save role</Button>
                    {selected.isActive
                      ? <Button variant="danger" onClick={() => { setDErr({}); setDForm({ reason: '' }); setDialog('suspend'); }}>Suspend</Button>
                      : <Button variant="secondary" onClick={() => setActive(true)}>Reactivate</Button>}
                  </div>
                  <p className="small muted">Suspension requires confirmation and a reason.</p>
                </>
              )}
            </Card>
          )}
        </div>
      )}

      {dialog === 'suspend' && (
        <Dialog title={`Suspend ${selected.fullName}?`} onClose={() => setDialog(null)}>
          <form onSubmit={submitDialog} className="stack">
            <p>They will be signed out and cannot sign in until reactivated. Their bookings and history are kept.</p>
            {dErr._ && <Alert type="error">{dErr._}</Alert>}
            <Textarea label="Reason (saved in the audit log)" rows={3} value={dForm.reason} onChange={(e) => setDForm({ reason: e.target.value })} error={dErr.reason} />
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit" variant="danger">Suspend account</Button>
            </div>
          </form>
        </Dialog>
      )}

      {dialog === 'create' && (
        <Dialog title="Add user" onClose={() => setDialog(null)}>
          <form onSubmit={submitDialog} className="stack" noValidate>
            {dErr._ && <Alert type="error">{dErr._}</Alert>}
            <Input label="Full name" value={dForm.fullName} onChange={(e) => setDForm({ ...dForm, fullName: e.target.value })} error={dErr.fullName} />
            <Input label="Email address" type="email" value={dForm.email} onChange={(e) => setDForm({ ...dForm, email: e.target.value })} error={dErr.email} />
            <Input label="Phone number" value={dForm.phone} onChange={(e) => setDForm({ ...dForm, phone: e.target.value })} error={dErr.phone} hint="Optional" />
            <PasswordInput label="Temporary password" value={dForm.password} onChange={(e) => setDForm({ ...dForm, password: e.target.value })} error={dErr.password} />
            <Select label="Role" value={dForm.role} onChange={(e) => setDForm({ ...dForm, role: e.target.value })} options={Object.entries(ROLE_LABEL)} />
            {BRANCH_ROLES.includes(dForm.role) && <BranchChecklist options={branchOptions} value={dForm.branchIds} onChange={(ids) => setDForm({ ...dForm, branchIds: ids })} />}
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit">Create account</Button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}