import { Link } from 'react-router-dom';
import { APP_NAME } from '../config/copy';

export default function Logo({ to = '/' }) {
  return (
    <Link to={to} className="logo" aria-label={`${APP_NAME} home`}>
      <span className="logo-mark" aria-hidden="true">{APP_NAME[0]}</span>
      <span className="logo-word">{APP_NAME}<span className="logo-dot">.</span></span>
    </Link>
  );
}