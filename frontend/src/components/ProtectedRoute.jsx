import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from '../context/AuthContext';
import { COPY } from '../config/copy';
import { Alert, Loading } from './ui';

// Shows the page only to signed-in users with an allowed role.
// The backend enforces the same rules on every API call.
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="customer-main"><Loading /></div>;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="customer-main" style={{ maxWidth: 640 }}>
        <Alert type="error" title={COPY.accessRestricted} inline>
          <Link to={HOME_BY_ROLE[user.role] || '/'}>{COPY.accessRestrictedText}</Link>
        </Alert>
      </div>
    );
  }
  return children;
}