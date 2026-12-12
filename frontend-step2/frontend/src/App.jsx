import { Routes, Route, Link } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/public/HomePage';
import RestaurantPage from './pages/public/RestaurantPage';
import LoginPage from './pages/public/LoginPage';
import RegisterPage from './pages/public/RegisterPage';
import ForgotPasswordPage from './pages/public/ForgotPasswordPage';
import ResetPasswordPage from './pages/public/ResetPasswordPage';
import MyReservationsPage from './pages/customer/MyReservationsPage';
import ReservationDetailPage from './pages/customer/ReservationDetailPage';
import NotificationsPage from './pages/customer/NotificationsPage';
import ProfilePage from './pages/customer/ProfilePage';
import Placeholder from './pages/Placeholder';

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          {/* Public */}
          <Route path="/" element={<HomePage />} />
          <Route path="/restaurants/:id" element={<RestaurantPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Any signed-in user */}
          <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

          {/* Customer */}
          <Route path="/my/reservations" element={<ProtectedRoute roles={['customer']}><MyReservationsPage /></ProtectedRoute>} />
          <Route path="/my/reservations/:reference" element={<ProtectedRoute roles={['customer']}><ReservationDetailPage /></ProtectedRoute>} />

          {/* Restaurant staff / manager / admin */}
          <Route path="/staff" element={<ProtectedRoute roles={['staff', 'manager', 'admin']}><Placeholder title="Bookings" /></ProtectedRoute>} />
          <Route path="/manager" element={<ProtectedRoute roles={['manager', 'admin']}><Placeholder title="Manage Branch" /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute roles={['admin']}><Placeholder title="Administration" /></ProtectedRoute>} />

          <Route path="*" element={<div className="card"><h1>Page not found</h1><Link to="/">Go home</Link></div>} />
        </Routes>
      </main>
    </>
  );
}
