// Reusable UI components (UI design page 16). Styling lives in index.css + styles/tokens.css.
import { useEffect, useId, useRef, useState } from 'react';
import { STATUS_LABEL } from '../config/copy';

export function Button({ variant = 'primary', size, block, className = '', ...props }) {
  const cls = ['btn', variant !== 'primary' && `btn-${variant}`, size === 'sm' && 'btn-sm', block && 'btn-block', className].filter(Boolean).join(' ');
  return <button type="button" className={cls} {...props} />;
}

// Label + control + hint/error, with ids wired up for screen readers
export function Field({ label, error, hint, children, className = '' }) {
  const id = useId();
  const describedBy = error ? `${id}-err` : hint ? `${id}-hint` : undefined;
  const control = typeof children === 'function' ? children({ id, 'aria-describedby': describedBy, 'aria-invalid': !!error }) : children;
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      {label && <label className="label" htmlFor={id}>{label}</label>}
      {control}
      {hint && !error && <div className="hint" id={`${id}-hint`}>{hint}</div>}
      {error && <div className="field-error" id={`${id}-err`} role="alert">{error}</div>}
    </div>
  );
}

export function Input({ label, error, hint, className, ...props }) {
  return <Field label={label} error={error} hint={hint} className={className}>{(a) => <input className="input" {...a} {...props} />}</Field>;
}

export function PasswordInput({ label = 'Password', error, hint, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint}>
      {(a) => (
        <div className="input-group">
          <input className="input" type={show ? 'text' : 'password'} {...a} {...props} style={{ paddingRight: 64 }} />
          <button type="button" className="link-btn small reveal" onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
        </div>
      )}
    </Field>
  );
}

export function Select({ label, error, hint, options, children, className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(a) => (
        <select className="select" {...a} {...props}>
          {options ? options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>)) : children}
        </select>
      )}
    </Field>
  );
}

export function Textarea({ label, error, hint, ...props }) {
  return <Field label={label} error={error} hint={hint}>{(a) => <textarea className="textarea" {...a} {...props} />}</Field>;
}

export function Card({ title, actions, className = '', children, as: Tag = 'section', ...props }) {
  return (
    <Tag className={`card ${className}`} {...props}>
      {(title || actions) && (
        <div className="card-header">
          {title && <h2 className="card-title">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}

export function StatCard({ label, value, note }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

export function Tabs({ tabs, active, onChange, label = 'Sections' }) {
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={t.id === active} className={`tab ${t.id === active ? 'active' : ''}`} onClick={() => onChange(t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

// Status shown as text as well as colour
export function StatusChip({ status, label, wide }) {
  return <span className={`chip chip-${status} ${wide ? 'chip-wide' : ''}`}>{label || STATUS_LABEL[status] || status}</span>;
}

export function Alert({ type = 'info', title, children, inline }) {
  if (!title && !children) return null;
  return (
    <div className={`alert alert-${type} ${inline ? 'alert-inline' : ''}`} role={type === 'error' ? 'alert' : 'status'}>
      {title && <b>{title}{inline && children ? ' · ' : ''}</b>}
      {children}
    </div>
  );
}

export function KV({ rows }) {
  return (
    <div className="kv">
      {rows.filter(Boolean).map(([k, v]) => (
        <div className="kv-row" key={k}><span className="kv-key">{k}</span><span className="kv-val">{v}</span></div>
      ))}
    </div>
  );
}

export function Loading({ text = 'Loading…' }) {
  return <p className="muted" role="status" aria-live="polite">{text}</p>;
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

// Accessible confirmation / form dialog (Escape closes, focus moves inside)
export function Dialog({ title, onClose, children, actions }) {
  const ref = useRef(null);
  // Keep the latest onClose without re-running the effect: parents pass a new function on every
  // render (every keystroke), and re-running it used to move focus to the close button each time.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const prev = document.activeElement;
    // Focus the first form field; fall back to the first button only if there are no fields
    const box = ref.current;
    (box?.querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled])') || box?.querySelector('button'))?.focus();
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []); // runs once when the dialog opens
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="spread" style={{ marginBottom: 'var(--space-4)' }}>
          <h2 className="card-title" style={{ fontSize: 'var(--text-xl)' }}>{title}</h2>
          <button type="button" className="link-btn" onClick={onClose} aria-label="Close dialog">✕</button>
        </div>
        {children}
        {actions && <div className="dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}

// Collects field errors from an ApiError
export function fieldErrorsOf(err) {
  return err?.fieldErrors ? err.fieldErrors() : {};
}