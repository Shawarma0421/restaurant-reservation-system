import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Alert, Field } from '../../components/ui';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(''); setFieldErrors({});
    if (form.password !== form.confirm) {
      setFieldErrors({ confirm: 'Passwords do not match' });
      return;
    }
    setBusy(true);
    try {
      const { confirm, ...body } = form;
      if (!body.phone) delete body.phone;
      await register(body);
      navigate(params.get('next') || '/', { replace: true });
    } catch (err) {
      // Form values are kept so the user can correct them (FR-15)
      setError(err.message);
      setFieldErrors(err.fieldErrors ? err.fieldErrors() : {});
    } finally {
      setBusy(false);
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="narrow card">
      <h1>Create an account</h1>
      <Alert>{error}</Alert>
      <form onSubmit={handleSubmit} noValidate>
        <Field label="Full name" error={fieldErrors.fullName}>
          <input value={form.fullName} onChange={set('fullName')} autoComplete="name" />
        </Field>
        <Field label="Email" error={fieldErrors.email}>
          <input type="email" value={form.email} onChange={set('email')} autoComplete="email" />
        </Field>
        <Field label="Phone (optional)" error={fieldErrors.phone}>
          <input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="012-3456789" />
        </Field>
        <Field label="Password" error={fieldErrors.password} hint="At least 8 characters, with a letter and a number">
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" error={fieldErrors.confirm}>
          <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
        </Field>
        <button className="btn btn-block" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="small" style={{ marginTop: 16 }}>Already registered? <Link to="/login">Sign in</Link></p>
    </div>
  );
}
