export type StaffRole = 'CONFERENCE_ADMIN' | 'CONFERENCE_TREASURER' | 'DISTRICT_PASTOR' | 'LOCAL_CLERK';

export interface Staff {
  id: number;
  email: string;
  phone_number: string;
  first_name: string;
  last_name: string;
  name: string;
  role: StaffRole;
  scope_name: string;
  church_id: number | null;
  church_name: string | null;
  district_id: number | null;
  district_name: string | null;
  station_id: number | null;
  is_active: boolean;
  web_login_linked: boolean;
  conference_name?: string;
}

export type TxStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVIEW';

export interface Allocation {
  category_id: number;
  category_name: string;
  category_kind: FundKind;
  amount: string;
  custom_description: string | null;
}

export interface Transaction {
  id: number;
  reference: string;
  phone_number: string;
  phone_display: string;
  member_name: string;
  church_name: string | null;
  district_name: string | null;
  station_name: string | null;
  total_amount: string;
  currency: string;
  status: TxStatus;
  failure_reason: string;
  mpesa_receipt_number: string;
  created_at: string;
  paid_at: string | null;
  allocations: Allocation[];
  provider?: string;
  provider_reference?: string;
  last_checked_at?: string | null;
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type FundKind = 'TITHE' | 'OFFERING' | 'CAMPAIGN' | 'OTHER';

export interface Fund {
  id: number;
  name: string;
  description: string | null;
  kind: FundKind;
  is_active: boolean;
  sort_order: number;
  starts_on: string | null;
  ends_on: string | null;
  station: number | null;
  district: number | null;
  church: number | null;
  accounting_code: string;
  requires_description: boolean;
  scope_label: string;
}

export interface Station {
  id: number;
  name: string;
}

export interface District {
  id: number;
  name: string;
  station: number;
  station_name: string;
}

export interface Church {
  id: number;
  name: string;
  district: number;
  district_name: string;
  station_id: number;
  station_name: string;
  is_active: boolean;
}

export interface Breakdown {
  id: number | null;
  name: string;
  value: number;
  gifts: number;
}

export interface Analytics {
  kpis: { total: number; tithe: number; offerings: number; members: number; growth: number };
  fund_breakdown: { name: string; value: number }[];
  weekly_data: { time: string; week_start: string; tithe: number; offering: number }[];
  station_breakdown: Breakdown[];
  district_breakdown: Breakdown[];
  church_breakdown: Breakdown[];
  pending_count: number;
  review_count: number;
}

/** Result shape every Server Action returns to its form. */
export type ActionState = { ok: boolean; message: string; fieldErrors?: Record<string, string> } | null;
