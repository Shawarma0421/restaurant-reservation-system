import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from '../../context/AuthContext';
import { Alert, Field } from '../../components/ui';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setFieldErrors({});
    try {
      const user = await login(form.email, form.password);
      navigate(params.get('next') || HOME_BY_ROLE[user.role] || '/', { replace: true });
    } catch (err) {
      setError(err.message);
      if (err.fieldErrors) setFieldErrors(err.fieldErrors());
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="narrow card">
      <h1>Sign in</h1>
      {params.get('expired') && <Alert type="info">Your session has ended. Please sign in again.</Alert>}
      {params.get('next') && !params.get('expired') && <Alert type="info">Please sign in to continue.</Alert>}
      <Alert>{error}</Alert>
      <form onSubmit={handleSubmit} noValidate>
        <Field label="Email" error={fieldErrors.email}>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        </Field>
        <Field label="Password" error={fieldErrors.password}>
          <input type="password" value={form.password} onChange={set('password')} autoComplete="current-password" required />
        </Field>
        <button className="btn btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="small" style={{ marginTop: 16 }}>
        <Link to="/forgot-password">Forgot password?</Link> · No account? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(params.get('next'))}` : ''}`}>Create one</Link>
      </p>
      <details className="small muted">
        <summary>Demo accounts</summary>
        <p>Password for all: <b>Password123</b><br />customer@demo.com · staff@demo.com · manager@demo.com · manager2@demo.com · admin@demo.com</p>
      </details>
    </div>
  );
}
