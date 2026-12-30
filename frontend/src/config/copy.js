// Static copy, navigation and labels in one place (easy to edit or translate).

export const APP_NAME = 'Tableful';
export const TIMEZONE_LABEL = 'MYT';

export const STATUS_LABEL = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  seated: 'Seated',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

// What the customer sees as the status line on their booking
export const CUSTOMER_STATUS_TEXT = {
  pending: 'Awaiting restaurant approval',
  confirmed: 'Confirmed',
  seated: 'Seated',
  completed: 'Completed',
  rejected: 'Not accepted by the restaurant',
  cancelled: 'Cancelled',
  no_show: 'Marked as no-show',
};

export const ROLE_LABEL = {
  customer: 'Customer',
  staff: 'Restaurant Staff',
  manager: 'Restaurant Manager',
  admin: 'System Administrator',
};

export const RESTAURANT_STATUS_LABEL = { active: 'Active', pending: 'Pending approval', suspended: 'Suspended' };

// Customer bottom navigation (Tableful design)
export const CUSTOMER_NAV = {
  guest: [
    { to: '/', label: 'Discover', icon: 'home', end: true },
    { to: '/cuisines', label: 'Cuisines', icon: 'plate' },
    { to: '/login', label: 'Sign in', icon: 'user' },
  ],
  customer: [
    { to: '/', label: 'Discover', icon: 'home', end: true },
    { to: '/cuisines', label: 'Cuisines', icon: 'plate' },
    { to: '/my/reservations', label: 'Tables', icon: 'calendar' },
    { to: '/notifications', label: 'Alerts', icon: 'bell', badge: 'unread' },
    { to: '/profile', label: 'Account', icon: 'user' },
  ],
};

// Operational left sidebar per role
export const OPS_NAV = {
  staff: [
    { to: '/staff', label: 'Reservations', icon: 'list', end: true },
    { to: '/staff/schedule', label: 'Table schedule', icon: 'grid' },
  ],
  manager: [
    { to: '/staff', label: 'Reservations', icon: 'list', end: true },
    { to: '/staff/schedule', label: 'Table schedule', icon: 'grid' },
    { to: '/manager/setup', label: 'Branch setup', icon: 'gear' },
    { to: '/manager/staff', label: 'Branch staff', icon: 'person' },
    { to: '/manager/reports', label: 'Reports', icon: 'chart' },
  ],
  admin: [
    { to: '/admin', label: 'User accounts', icon: 'person', end: true },
    { to: '/admin/restaurants', label: 'Restaurants', icon: 'list' },
    { to: '/admin/audit', label: 'Audit log', icon: 'grid' },
  ],
};

// Human-readable audit event names
export const AUDIT_EVENT_LABEL = {
  'reservation.create': 'Reservation request',
  'reservation.edit': 'Reservation changed',
  'reservation.cancel': 'Customer cancellation',
  'reservation.confirmed': 'Reservation status',
  'reservation.rejected': 'Reservation status',
  'reservation.cancelled': 'Reservation status',
  'reservation.seated': 'Reservation status',
  'reservation.completed': 'Reservation status',
  'reservation.no_show': 'Reservation status',
  'reservation.table_changed': 'Table change',
  'admin.user_role_change': 'Role assignment',
  'admin.user_suspend': 'Account suspension',
  'admin.user_reactivate': 'Account reactivation',
  'admin.user_create': 'Account created',
  'admin.user_update': 'Account details',
  'admin.user_branches': 'Branch scope',
  'admin.restaurant_create': 'Restaurant registration',
  'admin.restaurant_update': 'Registration update',
  'admin.branch_create': 'Branch registration',
  'admin.branch_activate': 'Branch activated',
  'admin.branch_deactivate': 'Branch deactivated',
  'branch.update': 'Booking rules',
  'branch.hours_update': 'Opening hours',
  'table.create': 'Table added',
  'table.update': 'Table updated',
  'restaurant.profile_update': 'Restaurant profile',
  'staff.create': 'Staff account created',
  'staff.assign': 'Staff assignment',
  'staff.remove': 'Staff removed',
  'auth.login': 'Sign in',
  'auth.login_failed': 'Failed sign-in',
  'auth.password_changed': 'Password changed',
  'auth.password_reset_requested': 'Password reset requested',
  'auth.password_reset': 'Password reset',
  'user.register': 'Customer registration',
};

export const AUDIT_GROUPS = [
  ['', 'All event types'],
  ['reservation', 'Reservations'],
  ['admin', 'Accounts & registrations'],
  ['branch', 'Branch settings'],
  ['table', 'Tables'],
  ['staff', 'Staff'],
  ['auth', 'Sign-ins & passwords'],
];

export const COPY = {
  heroTitle: 'Every restaurant in town, at one table',
  heroText: 'Find a place you will love and reserve a table in under a minute.',
  heroImage: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=70',
  accountTitle: 'Account access',
  accountText: 'Sign in to book a table or open your assigned workspace.',
  resetInfo: 'If an account exists for this address, follow the reset instructions.',
  staffApprovalTitle: 'Staff approval required',
  staffApprovalText: 'Your request will appear as Pending until the restaurant responds.',
  instantTitle: 'Instant confirmation',
  instantText: 'This restaurant confirms available tables straight away.',
  availabilityRecheck: 'Availability is checked again at confirmation.',
  noTimes: 'No times available',
  noTimesText: 'Choose another date or party size.',
  accessRestricted: 'Access restricted',
  accessRestrictedText: 'Return to your dashboard.',
};

// Restaurants in the sample data are in Malaysia; times are shown in branch time
export const BRANCH_TZ = 'Asia/Kuala_Lumpur';