import type { StaffRole } from './types';

// Must match users.models.StaffRole on the Django side, which enforces all of this.
export const ROLE_LABELS: Record<StaffRole, string> = {
  CONFERENCE_ADMIN: 'Conference Admin',
  CONFERENCE_TREASURER: 'Conference Treasurer',
  DISTRICT_PASTOR: 'District Pastor',
  LOCAL_CLERK: 'Local Church Clerk',
};

export const ROLES = Object.keys(ROLE_LABELS) as StaffRole[];

/** Treasurer and admin see the whole conference; pastors a district; clerks one church. */
export const isConferenceLevel = (role?: StaffRole) => role === 'CONFERENCE_ADMIN' || role === 'CONFERENCE_TREASURER';
export const canManageFunds = isConferenceLevel;
export const canResolveReview = isConferenceLevel;
export const isAdmin = (role?: StaffRole) => role === 'CONFERENCE_ADMIN';

export type Area = 'dashboard' | 'transactions' | 'funds' | 'organization' | 'staff';

export const AREA_ACCESS: Record<Area, (role: StaffRole) => boolean> = {
  dashboard: () => true,
  transactions: () => true,
  funds: canManageFunds,
  organization: isAdmin,
  staff: isAdmin,
};
