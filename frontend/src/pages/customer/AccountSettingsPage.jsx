import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { relativeStamp } from '../../utils/format';
import { Alert, Button, Card, Empty, Input, Loading, PasswordInput, fieldErrorsOf } from '../../components/ui';

function Notifications() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => api('/notifications').then(setData).catch((err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);

  async function markAll() {
    await api('/notifications/read-all', { method: 'POST' }).catch(() => {});
    window.dispatchEvent(new Event('notifications:changed'));
    load();
  }

  return (
    <Card className="stack">
      <div>
        <h1 className="display page-title">Notifications</h1>
        <p className="lead">Booking updates for your account.</p>
      </div>
      <div className="spread">
        <h2 className="card-title">Recent updates</h2>
        {data?.unread > 0 && <button className="link-btn" onClick={markAll}>Mark all as read</button>}
      </div>
      {error && <Alert type="error">{error}</Alert>}
      {!data && !error && <Loading />}
      {data?.data.length === 0 && <Empty>No notifications yet.</Empty>}
      {data?.data.map((n, i) => (
        <div key={n.id} className={i ? 'activity-item' : ''}>
          {!n.isRead
            ? <div className="note-box"><b>{n.title}</b>{n.message}</div>
            : <><b>{n.title}</b><p>{n.message}</p></>}
          <p className="small muted" style={{ marginTop: 6 }}>
            {relativeStamp(n.createdAt)}
            {n.reference && user.role === 'customer' && <>{' '}&nbsp;<Link to={`/my/reservations?ref=${n.reference}`}>View reservation →</Link></>}
          </p>
        </div>
      ))}
    </Card>
  );
}

function Profile() {
  const { user, setUser, logout } = useAuth();
  const [form, setForm] = useState({ fullName: user.fullName, phone: user.phone || '' });
  const [msg, setMsg] = useState({});
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState({});

  async function save(e) {
    e.preventDefault();
    setMsg({});
    try {
      const d = await api('/auth/me', { method: 'PATCH', body: { fullName: form.fullName, phone: form.phone.trim() || null } });
      setUser(d.user);
      setMsg({ ok: 'Your details have been saved.' });
    } catch (err) { setMsg({ _: err.message, ...fieldErrorsOf(err) }); }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwMsg({});
    try {
      await api('/auth/change-password', { method: 'POST', body: pw });
      setPw({ currentPassword: '', newPassword: '' });
      setPwMsg({ ok: 'Password changed.' });
    } catch (err) { setPwMsg({ _: err.message, ...fieldErrorsOf(err) }); }
  }

  return (
    <div className="stack">
      <Card as="form" onSubmit={save} noValidate>
        <div className="stack">
          <div>
            <h1 className="display page-title">Profile</h1>
            <p className="lead">Update your contact information.</p>
          </div>
          {msg.ok && <Alert type="success">{msg.ok}</Alert>}
          {msg._ && <Alert type="error">{msg._}</Alert>}
          <Input label="Full name" autoComplete="name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} error={msg.fullName} />
          <Input label="Email address" type="email" value={user.email} disabled hint="Contact support to change your sign-in email." />
          <Input label="Phone number" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} error={msg.phone} />
          <div className="row-center">
            <Button type="submit">Save changes</Button>
            <Button variant="secondary" onClick={() => logout()}>Sign out</Button>
          </div>
        </div>
      </Card>

      <Card as="form" onSubmit={changePassword} noValidate>
        <div className="stack">
          <h2 className="card-title">Change password</h2>
          {pwMsg.ok && <Alert type="success">{pwMsg.ok}</Alert>}
          {pwMsg._ && <Alert type="error">{pwMsg._}</Alert>}
          <PasswordInput label="Current password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={pwMsg.currentPassword} />
          <PasswordInput label="New password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={pwMsg.newPassword} hint="At least 8 characters with a letter and a number" />
          <div><Button type="submit" variant="secondary">Change password</Button></div>
        </div>
      </Card>
    </div>
  );
}

// Customer · Notifications (/notifications) or profile (/profile) — one per tab (UI page 7, FR-07/13)
export default function AccountSettingsPage() {
  const { pathname } = useLocation();
  return (
    <div className="narrow-page">
      {pathname === '/notifications' ? <Notifications /> : <Profile />}
    </div>
  );
}