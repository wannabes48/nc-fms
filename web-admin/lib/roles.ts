// Staff roles returned by /api/auth/staff-login/. Must match users.models.StaffRole on the backend.
export type StaffRole = 'CONFERENCE_ADMIN' | 'CONFERENCE_TREASURER' | 'DISTRICT_PASTOR' | 'LOCAL_CLERK';

export const ROLE_LABELS: Record<StaffRole, string> = {
  CONFERENCE_ADMIN: 'Conference Admin',
  CONFERENCE_TREASURER: 'Conference Treasurer',
  DISTRICT_PASTOR: 'District Pastor',
  LOCAL_CLERK: 'Local Church Clerk',
};

export const isConferenceAdmin = (role?: string) => role === 'CONFERENCE_ADMIN';

// Admin and treasurer manage offering categories.
export const canManageFunds = (role?: string) => role === 'CONFERENCE_ADMIN' || role === 'CONFERENCE_TREASURER';
