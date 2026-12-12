import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Button, Card, PasswordInput, fieldErrorsOf } from '../../components/ui';

// Opened from the reset link: choose a new password
export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState({});

  async function submit(e) {
    e.preventDefault();
    setErr({});
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token: params.get('token') || '', newPassword: password } });
      setDone(true);
    } catch (error) {
      setErr({ _: error.message, ...fieldErrorsOf(error) });
    }
  }

  return (
    <div style={{ maxWidth: 440 }}>
      <Card as="form" onSubmit={submit} noValidate>
        <div className="stack">
          <h1 className="display" style={{ fontSize: 'var(--text-2xl)' }}>Choose a new password</h1>
          {err._ && <Alert type="error">{err._}</Alert>}
          {done ? (
            <Alert type="success" title="Password changed"><Link to="/login">Sign in with your new password</Link></Alert>
          ) : (
            <>
              <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={err.newPassword} hint="At least 8 characters with a letter and a number" />
              <Button type="submit" block>Save password</Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}