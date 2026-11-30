export type TxStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REVIEW';
export type CategoryKind = 'TITHE' | 'OFFERING' | 'CAMPAIGN' | 'OTHER';

export interface Profile {
  first_name: string;
  last_name: string;
  email: string;
  phone_number: string;
  phone_display: string;
  local_church_id: number | null;
  local_church_name: string | null;
  district_name: string | null;
  station_name: string | null;
  sms_receipts: boolean;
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

export interface Category {
  id: number;
  name: string;
  description: string | null;
  kind: CategoryKind;
  requires_description: boolean;
  ends_on: string | null;
}

export interface Allocation {
  category_id: number;
  category_name: string;
  category_kind: CategoryKind;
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
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Summary {
  year: number;
  total: string;
  tithe: string;
  offerings: string;
  count: number;
  by_category: { id: number; name: string; kind: CategoryKind; total: string }[];
  years: number[];
}

export interface PaymentStatus {
  status: TxStatus;
  reference: string;
  mpesa_receipt_number: string;
  failure_reason: string;
  paid_at: string | null;
}

/** A line the member is about to give (before payment). */
export interface GiftLine {
  categoryId: number;
  categoryName: string;
  amount: number;
  description?: string;
}
