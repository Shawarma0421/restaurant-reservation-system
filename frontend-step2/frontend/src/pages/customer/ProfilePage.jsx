import { useState } from 'react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Alert, Field } from '../../components/ui';

// Profile and password (any signed-in user)
export default function ProfilePage() {
  const { user, setUser } = useAuth();

  const [profile, setProfile] = useState({ fullName: user.fullName, phone: user.phone || '' });
  const [pMsg, setPMsg] = useState({});
  const [pErr, setPErr] = useState({});

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState({});
  const [pwErr, setPwErr] = useState({});

  async function saveProfile(e) {
    e.preventDefault();
    setPMsg({}); setPErr({});
    try {
      const d = await api('/auth/me', { method: 'PATCH', body: { fullName: profile.fullName, phone: profile.phone.trim() || null } });
      setUser(d.user);
      setPMsg({ success: 'Profile updated' });
    } catch (err) {
      setPMsg({ error: err.message });
      setPErr(err.fieldErrors ? err.fieldErrors() : {});
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwMsg({}); setPwErr({});
    if (pw.newPassword !== pw.confirm) { setPwErr({ confirm: 'Passwords do not match' }); return; }
    try {
      await api('/auth/change-password', { method: 'POST', body: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setPwMsg({ success: 'Password changed' });
    } catch (err) {
      setPwMsg({ error: err.message });
      setPwErr(err.fieldErrors ? err.fieldErrors() : {});
    }
  }

  return (
    <div className="stack" style={{ maxWidth: 520 }}>
      <h1>My profile</h1>

      <form className="card" onSubmit={saveProfile} noValidate>
        <h2>Details</h2>
        <Alert type="success">{pMsg.success}</Alert>
        <Alert>{pMsg.error}</Alert>
        <Field label="Email"><input value={user.email} disabled /></Field>
        <Field label="Full name" error={pErr.fullName}>
          <input value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} />
        </Field>
        <Field label="Phone" error={pErr.phone}>
          <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
        </Field>
        <button className="btn">Save</button>
      </form>

      <form className="card" onSubmit={changePassword} noValidate>
        <h2>Change password</h2>
        <Alert type="success">{pwMsg.success}</Alert>
        <Alert>{pwMsg.error}</Alert>
        <Field label="Current password" error={pwErr.currentPassword}>
          <input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" />
        </Field>
        <Field label="New password" error={pwErr.newPassword} hint="At least 8 characters, with a letter and a number">
          <input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password" error={pwErr.confirm}>
          <input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" />
        </Field>
        <button className="btn">Change password</button>
      </form>
    </div>
  );
}
