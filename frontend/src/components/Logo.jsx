import { Link } from 'react-router-dom';
import { APP_NAME } from '../config/copy';

// Tableful mark: a rounded square holding a plate with a yellow slice
export default function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo" aria-label={`${APP_NAME} home`}>
      <svg className="logo-mark" viewBox="0 0 34 34" aria-hidden="true">
        <rect width="34" height="34" rx="9" fill="currentColor" />
        <circle cx="17" cy="17" r="9.5" fill="#fff" />
        <path d="M17 17V7.5A9.5 9.5 0 0 1 26.5 17Z" fill="var(--color-sun)" />
      </svg>
      <span className="logo-word">{APP_NAME}</span>
    </Link>
  );
}
