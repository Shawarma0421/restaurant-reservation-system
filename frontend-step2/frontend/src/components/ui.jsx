// Small reusable UI pieces used across the app
import { STATUS_LABEL } from '../utils/format';

export function Alert({ type = 'error', children }) {
  if (!children) return null;
  return <div className={`alert alert-${type}`} role={type === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function Field({ label, error, children, hint }) {
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      {label && <label>{label}</label>}
      {children}
      {hint && !error && <div className="muted small" style={{ marginTop: 4 }}>{hint}</div>}
      {error && <div className="field-error">{error}</div>}
    </div>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABEL[status] || status}</span>;
}

export function Loading({ text = 'Loading…' }) {
  return <p className="muted">{text}</p>;
}

export function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="spread" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="link-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
