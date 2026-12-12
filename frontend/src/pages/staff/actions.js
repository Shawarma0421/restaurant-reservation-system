// Buttons offered for each status (mirrors the backend's allowed transitions, report 8.11)
export const ACTIONS = {
  pending: [
    { to: 'confirmed', label: 'Confirm', variant: 'primary' },
    { to: 'rejected', label: 'Reject', variant: 'danger', needsReason: true },
  ],
  confirmed: [
    { to: 'seated', label: 'Mark seated', variant: 'primary' },
    { to: 'no_show', label: 'Mark no-show', variant: 'secondary' },
    { to: 'cancelled', label: 'Cancel booking', variant: 'danger', needsReason: true },
  ],
  seated: [{ to: 'completed', label: 'Mark completed', variant: 'primary' }],
};