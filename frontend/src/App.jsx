import { Routes, Route, Link } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import CustomerLayout from './layouts/CustomerLayout';
import OpsLayout from './layouts/OpsLayout';
import DiscoverPage from './pages/public/DiscoverPage';
import RestaurantPage from './pages/public/RestaurantPage';
import AccountPage from './pages/public/AccountPage';
import ResetPasswordPage from './pages/public/ResetPasswordPage';
import CuisinesPage from './pages/public/CuisinesPage';
import CreditsPage from './pages/public/CreditsPage';
import ReviewPage from './pages/customer/ReviewPage';
import MyReservationsPage from './pages/customer/MyReservationsPage';
import AccountSettingsPage from './pages/customer/AccountSettingsPage';
import ReservationsPage from './pages/staff/ReservationsPage';
import SchedulePage from './pages/staff/SchedulePage';
import BranchSetupPage from './pages/manager/BranchSetupPage';
import BranchStaffPage from './pages/manager/BranchStaffPage';
import ReportsPage from './pages/manager/ReportsPage';
import UsersPage from './pages/admin/UsersPage';
import RestaurantsPage from './pages/admin/RestaurantsPage';
import AuditPage from './pages/admin/AuditPage';

const OPS = ['staff', 'manager', 'admin'];
const MANAGE = ['manager', 'admin'];

export default function App() {
  return (
    <Routes>
      {/* Customer-facing pages: top navigation (UI pages 2–7, 15) */}
      <Route element={<CustomerLayout />}>
        <Route path="/" element={<DiscoverPage />} />
        <Route path="/restaurants/:id" element={<RestaurantPage />} />
        <Route path="/cuisines" element={<CuisinesPage />} />
        <Route path="/credits" element={<CreditsPage />} />
        <Route path="/restaurants/:id/review" element={<ProtectedRoute roles={['customer']}><ReviewPage /></ProtectedRoute>} />
        <Route path="/login" element={<AccountPage />} />
        <Route path="/register" element={<AccountPage />} />
        <Route path="/forgot-password" element={<AccountPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/my/reservations" element={<ProtectedRoute roles={['customer']}><MyReservationsPage /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><AccountSettingsPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><AccountSettingsPage /></ProtectedRoute>} />
        <Route path="*" element={<div className="card"><h1 className="display page-title">Page not found</h1><p style={{ marginTop: 12 }}><Link to="/">Back to Discover</Link></p></div>} />
      </Route>

      {/* Operational workspace: forest sidebar (UI pages 8–14) */}
      <Route element={<ProtectedRoute roles={OPS}><OpsLayout /></ProtectedRoute>}>
        <Route path="/staff" element={<ReservationsPage />} />
        <Route path="/staff/schedule" element={<SchedulePage />} />
        <Route path="/manager/setup" element={<ProtectedRoute roles={MANAGE}><BranchSetupPage /></ProtectedRoute>} />
        <Route path="/manager/staff" element={<ProtectedRoute roles={MANAGE}><BranchStaffPage /></ProtectedRoute>} />
        <Route path="/manager/reports" element={<ProtectedRoute roles={MANAGE}><ReportsPage /></ProtectedRoute>} />
        <Route path="/manager" element={<ProtectedRoute roles={MANAGE}><BranchSetupPage /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute roles={['admin']}><UsersPage /></ProtectedRoute>} />
        <Route path="/admin/restaurants" element={<ProtectedRoute roles={['admin']}><RestaurantsPage /></ProtectedRoute>} />
        <Route path="/admin/audit" element={<ProtectedRoute roles={['admin']}><AuditPage /></ProtectedRoute>} />
      </Route>
    </Routes>
  );
}