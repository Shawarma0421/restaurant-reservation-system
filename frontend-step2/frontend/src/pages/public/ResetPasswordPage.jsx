import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Field } from '../../components/ui';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setFieldErrors({});
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token: params.get('token') || '', newPassword: password } });
      setDone(true);
    } catch (err) {
      setError(err.message);
      setFieldErrors(err.fieldErrors ? err.fieldErrors() : {});
    }
  }

  return (
    <div className="narrow card">
      <h1>Choose a new password</h1>
      <Alert>{error}</Alert>
      {done ? (
        <Alert type="success">Password changed. <Link to="/login">Sign in</Link></Alert>
      ) : (
        <form onSubmit={handleSubmit}>
          <Field label="New password" error={fieldErrors.newPassword} hint="At least 8 characters, with a letter and a number">
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
          <button className="btn btn-block">Save password</button>
        </form>
      )}
    </div>
  );
}
