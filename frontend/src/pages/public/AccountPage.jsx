import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth, HOME_BY_ROLE } from '../../context/AuthContext';
import { COPY } from '../../config/copy';
import { Alert, Button, Card, Input, PasswordInput, fieldErrorsOf } from '../../components/ui';

// All roles · Account access: sign in, create account, reset password (UI page 3, FR-01/02)
export default function AccountPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const next = params.get('next');

  const signInRef = useRef(null);
  const createRef = useRef(null);
  const resetRef = useRef(null);

  // /register and /forgot-password open this page with that card in focus
  useEffect(() => {
    const target = location.pathname === '/register' ? createRef : location.pathname === '/forgot-password' ? resetRef : null;
    if (target?.current) {
      target.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.current.querySelector('input')?.focus();
    }
  }, [location.pathname]);

  // ---- Sign in ----
  const [si, setSi] = useState({ email: '', password: '' });
  const [siErr, setSiErr] = useState({});
  const [siBusy, setSiBusy] = useState(false);
  async function signIn(e) {
    e.preventDefault();
    setSiBusy(true); setSiErr({});
    try {
      const user = await login(si.email, si.password);
      navigate(next || HOME_BY_ROLE[user.role] || '/', { replace: true });
    } catch (err) {
      setSiErr({ _: err.message, ...fieldErrorsOf(err) });
    } finally { setSiBusy(false); }
  }

  // ---- Create account ----
  const [ca, setCa] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [caErr, setCaErr] = useState({});
  const [caBusy, setCaBusy] = useState(false);
  async function create(e) {
    e.preventDefault();
    setCaBusy(true); setCaErr({});
    try {
      const body = { ...ca };
      if (!body.phone.trim()) delete body.phone;
      await register(body);
      navigate(next || '/', { replace: true });
    } catch (err) {
      setCaErr({ _: err.message, ...fieldErrorsOf(err) }); // entered values are kept (FR-15)
    } finally { setCaBusy(false); }
  }

  // ---- Reset ----
  const [resetEmail, setResetEmail] = useState('');
  const [reset, setReset] = useState(null);
  const [resetErr, setResetErr] = useState('');
  async function requestReset(e) {
    e.preventDefault();
    setResetErr('');
    try { setReset(await api('/auth/forgot-password', { method: 'POST', body: { email: resetEmail } })); }
    catch (err) { setResetErr(err.message); }
  }

  const focusCard = (ref) => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); ref.current?.querySelector('input')?.focus(); };

  return (
    <div className="stack-lg">
      <div>
        <h1 className="display page-title">{COPY.accountTitle}</h1>
        <p className="lead">{COPY.accountText}</p>
      </div>
      {params.get('expired') && <Alert type="info">Your session has ended. Please sign in again.</Alert>}
      {next && !params.get('expired') && <Alert type="info">Please sign in to continue.</Alert>}

      <div className="grid-3">
        <Card as="form" onSubmit={signIn} noValidate>
          <div className="stack" ref={signInRef}>
            <h2 className="display" style={{ fontSize: 'var(--text-2xl)' }}>Sign in</h2>
            {siErr._ && <Alert type="error">{siErr._}</Alert>}
            <Input label="Email address" type="email" autoComplete="email" placeholder="amina@example.com" value={si.email} onChange={(e) => setSi({ ...si, email: e.target.value })} error={siErr.email} />
            <PasswordInput autoComplete="current-password" value={si.password} onChange={(e) => setSi({ ...si, password: e.target.value })} error={siErr.password} />
            <button type="button" className="link-btn" onClick={() => focusCard(resetRef)}>Forgot password?</button>
            <Button type="submit" block disabled={siBusy}>{siBusy ? 'Signing in…' : 'Sign in'}</Button>
            <p>New here? <button type="button" className="link-btn" onClick={() => focusCard(createRef)}>Create an account</button></p>
          </div>
        </Card>

        <Card as="form" onSubmit={create} noValidate>
          <div className="stack" ref={createRef}>
            <h2 className="display" style={{ fontSize: 'var(--text-2xl)' }}>Create an account</h2>
            {caErr._ && <Alert type="error">{caErr._}</Alert>}
            <Input label="Full name" autoComplete="name" value={ca.fullName} onChange={(e) => setCa({ ...ca, fullName: e.target.value })} error={caErr.fullName} />
            <Input label="Email address" type="email" autoComplete="email" value={ca.email} onChange={(e) => setCa({ ...ca, email: e.target.value })} error={caErr.email} />
            <Input label="Phone number" type="tel" autoComplete="tel" placeholder="+60 12 000 0142" value={ca.phone} onChange={(e) => setCa({ ...ca, phone: e.target.value })} error={caErr.phone} hint="Optional" />
            <PasswordInput autoComplete="new-password" placeholder="Create a password" value={ca.password} onChange={(e) => setCa({ ...ca, password: e.target.value })} error={caErr.password} hint="At least 8 characters with a letter and a number" />
            <Button type="submit" block disabled={caBusy}>{caBusy ? 'Creating account…' : 'Create account'}</Button>
            <p>Already registered? <button type="button" className="link-btn" onClick={() => focusCard(signInRef)}>Sign in</button></p>
          </div>
        </Card>

        <Card as="form" onSubmit={requestReset} noValidate>
          <div className="stack" ref={resetRef}>
            <h2 className="display" style={{ fontSize: 'var(--text-2xl)' }}>Reset your password</h2>
            {resetErr && <Alert type="error">{resetErr}</Alert>}
            <Input label="Email address" type="email" autoComplete="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} />
            <Button type="submit" block>Request reset link</Button>
            {reset && <Alert type="info">{COPY.resetInfo}</Alert>}
            {/* No email service in development: the API returns the reset token instead */}
            {reset?.devResetToken && <p className="small">Development mode: <Link to={`/reset-password?token=${reset.devResetToken}`}>open the reset form</Link></p>}
            <button type="button" className="link-btn" onClick={() => focusCard(signInRef)}>Back to sign in</button>
          </div>
        </Card>
      </div>
    </div>
  );
}