import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { Alert, Field } from '../../components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      setResult(await api('/auth/forgot-password', { method: 'POST', body: { email } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="narrow card">
      <h1>Reset your password</h1>
      <Alert>{error}</Alert>
      {result ? (
        <>
          <Alert type="success">{result.message}</Alert>
          {/* Development only: the backend returns the token because no email service is set up */}
          {result.devResetToken && (
            <Alert type="info">
              Development mode: <Link to={`/reset-password?token=${result.devResetToken}`}>open the reset link</Link>
            </Alert>
          )}
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <Field label="Email">
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <button className="btn btn-block" disabled={busy}>Send reset link</button>
        </form>
      )}
      <p className="small" style={{ marginTop: 16 }}><Link to="/login">Back to sign in</Link></p>
    </div>
  );
}
