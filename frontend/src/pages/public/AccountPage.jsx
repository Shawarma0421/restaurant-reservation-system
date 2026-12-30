import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useAuth, HOME_BY_ROLE } from '../../context/AuthContext';
import { APP_NAME, COPY } from '../../config/copy';
import { Alert, Button, Input, PasswordInput, fieldErrorsOf } from '../../components/ui';

const MODES = { '/login': 'signin', '/register': 'create', '/forgot-password': 'reset' };
const PATHS = { signin: '/login', create: '/register', reset: '/forgot-password' };

// Only return to ?next= when that page is meant for the account's role:
// a customer is not sent to /staff, and staff are not sent to customer-only pages.
const WORKSPACE = /^\/(staff|manager|admin)(\/|\?|$)/;
const CUSTOMER_ONLY = /^\/(my\/|restaurants\/[^/]+\/review)/;
function allowedNext(next, role) {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return null;
  if (role === 'customer') return WORKSPACE.test(next) ? null : next;
  if (role === 'admin' && /^\/(staff|manager)/.test(next)) return next;
  if (role === 'staff' && /^\/(manager|admin)/.test(next)) return null;
  if (role === 'manager' && /^\/admin/.test(next)) return null;
  return CUSTOMER_ONLY.test(next) ? null : next;
}

// All roles · Account access: sign in, create account, reset password (Tableful design, FR-01/02)
// One form shows at a time; /login, /register and /forgot-password pick which.
export default function AccountPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const next = params.get('next');
  const mode = MODES[location.pathname] || 'signin';

  // Switch form, keeping ?next so the user returns to their booking afterwards
  const go = (m) => navigate({ pathname: PATHS[m], search: next ? `?next=${encodeURIComponent(next)}` : '' }, { replace: true });

  useEffect(() => { document.querySelector('.auth-form input')?.focus(); }, [mode]);

  // ---- Sign in ----
  const [si, setSi] = useState({ email: '', password: '' });
  const [siErr, setSiErr] = useState({});
  const [siBusy, setSiBusy] = useState(false);
  async function signIn(e) {
    e.preventDefault();
    setSiBusy(true); setSiErr({});
    try {
      const user = await login(si.email, si.password);
      navigate(allowedNext(next, user.role) || HOME_BY_ROLE[user.role] || '/', { replace: true });
    } catch (err) {
      const fields = fieldErrorsOf(err);
      // Field errors already show under each box; only show the banner for other problems (e.g. wrong password)
      setSiErr({ _: Object.keys(fields).length ? '' : err.message, ...fields });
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
      navigate(allowedNext(next, 'customer') || '/', { replace: true });
    } catch (err) {
      const fields = fieldErrorsOf(err);
      setCaErr({ _: Object.keys(fields).length ? '' : err.message, ...fields }); // entered values are kept (FR-15)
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

  return (
    <div className="auth">
      <aside className="auth-side" style={{ backgroundImage: `url(${COPY.heroImage})` }}>
        <div className="auth-side-inner">
          <h2>Good food is better at the right table</h2>
          <ul>
            <li>See live times at restaurants across town</li>
            <li>Book, change or cancel in a few taps</li>
            <li>Get told the moment the restaurant confirms</li>
          </ul>
        </div>
      </aside>

      <section className="auth-panel">
        {params.get('expired') && <Alert type="info">Your session has ended. Please sign in again.</Alert>}
        {next && !params.get('expired') && <Alert type="info">Sign in to finish your booking.</Alert>}

        {mode !== 'reset' && (
          <div className="auth-switch" role="tablist" aria-label="Account">
            <button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'active' : ''} onClick={() => go('signin')}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === 'create'} className={mode === 'create' ? 'active' : ''} onClick={() => go('create')}>Create account</button>
          </div>
        )}

        {mode === 'signin' && (
          <form className="auth-form stack" onSubmit={signIn} noValidate>
            <div>
              <h1 className="auth-title">Welcome back</h1>
              <p className="muted">{COPY.accountText}</p>
            </div>
            {siErr._ && <Alert type="error">{siErr._}</Alert>}
            <Input label="Email address" type="email" autoComplete="email" placeholder="amina@example.com" value={si.email} onChange={(e) => setSi({ ...si, email: e.target.value })} error={siErr.email} />
            <PasswordInput autoComplete="current-password" value={si.password} onChange={(e) => setSi({ ...si, password: e.target.value })} error={siErr.password} />
            <div className="spread">
              <span />
              <button type="button" className="link-btn small" onClick={() => go('reset')}>Forgot password?</button>
            </div>
            <Button type="submit" block disabled={siBusy}>{siBusy ? 'Signing in…' : 'Sign in'}</Button>
            <p className="center muted">New to {APP_NAME}? <button type="button" className="link-btn" onClick={() => go('create')}>Create an account</button></p>
          </form>
        )}

        {mode === 'create' && (
          <form className="auth-form stack" onSubmit={create} noValidate>
            <div>
              <h1 className="auth-title">Create your account</h1>
              <p className="muted">It takes a minute, and you can book straight away.</p>
            </div>
            {caErr._ && <Alert type="error">{caErr._}</Alert>}
            <Input label="Full name" autoComplete="name" value={ca.fullName} onChange={(e) => setCa({ ...ca, fullName: e.target.value })} error={caErr.fullName} />
            <Input label="Email address" type="email" autoComplete="email" value={ca.email} onChange={(e) => setCa({ ...ca, email: e.target.value })} error={caErr.email} />
            <Input label="Phone number" type="tel" autoComplete="tel" placeholder="+60 12 000 0142" value={ca.phone} onChange={(e) => setCa({ ...ca, phone: e.target.value })} error={caErr.phone} hint="Optional" />
            <PasswordInput autoComplete="new-password" placeholder="Create a password" value={ca.password} onChange={(e) => setCa({ ...ca, password: e.target.value })} error={caErr.password} hint="At least 8 characters with a letter and a number" />
            <Button type="submit" block disabled={caBusy}>{caBusy ? 'Creating account…' : 'Create account'}</Button>
            <p className="center muted">Already registered? <button type="button" className="link-btn" onClick={() => go('signin')}>Sign in</button></p>
          </form>
        )}

        {mode === 'reset' && (
          <form className="auth-form stack" onSubmit={requestReset} noValidate>
            <div>
              <h1 className="auth-title">Reset your password</h1>
              <p className="muted">Enter your email and we will send you a reset link.</p>
            </div>
            {resetErr && <Alert type="error">{resetErr}</Alert>}
            <Input label="Email address" type="email" autoComplete="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} />
            <Button type="submit" block>Request reset link</Button>
            {reset && <Alert type="info">{COPY.resetInfo}</Alert>}
            {/* No email service in development: the API returns the reset token instead */}
            {reset?.devResetToken && <p className="small">Development mode: <Link to={`/reset-password?token=${reset.devResetToken}`}>open the reset form</Link></p>}
            <p className="center"><button type="button" className="link-btn" onClick={() => go('signin')}>← Back to sign in</button></p>
          </form>
        )}
      </section>
    </div>
  );
}
