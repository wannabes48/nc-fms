import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from './supabase/server';
import { AREA_ACCESS, type Area } from './roles';
import type { Staff } from './types';

export const API_URL = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(public status: number, message: string, public body: unknown = null) {
    super(message);
  }
}

/** The signed-in user's Supabase access token, read from the session cookie. */
export const getAccessToken = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
});

/** Turn a DRF error body into one readable sentence plus per-field messages. */
export function describeError(body: unknown): { message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  if (!body || typeof body !== 'object') return { message: 'Something went wrong. Please try again.', fieldErrors };
  const b = body as Record<string, unknown>;
  for (const [key, value] of Object.entries(b)) {
    const text = Array.isArray(value) ? String(value[0]) : typeof value === 'string' ? value : null;
    if (text && !['error', 'detail', 'message', 'non_field_errors'].includes(key)) fieldErrors[key] = text;
  }
  const top = b.error ?? b.detail ?? (Array.isArray(b.non_field_errors) ? b.non_field_errors[0] : undefined);
  const message = typeof top === 'string' ? top : Object.values(fieldErrors)[0] ?? 'Something went wrong. Please try again.';
  return { message, fieldErrors };
}

/**
 * Call the Django API as the signed-in staff member. Server-side only, so the
 * token never reaches browser JavaScript and Django needs no CORS for the dashboard.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) redirect('/login');

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    throw new ApiError(503, 'The treasury server could not be reached. Check that the API is running.');
  }

  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, describeError(body).message, body);
  return body as T;
}

/** Query string from an object, skipping empty values. */
export function qs(params: Record<string, string | number | undefined | null>) {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') search.set(k, String(v));
  const s = search.toString();
  return s ? `?${s}` : '';
}

/** The signed-in staff member, once per request. Redirects to /login when the API rejects the session. */
export const getStaff = cache(async (): Promise<Staff> => {
  try {
    return await api<Staff>('/api/auth/me/');
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
      redirect(`/auth/signout?reason=${e.status === 403 ? 'no-access' : 'not-registered'}`);
    }
    throw e;
  }
});

/** Page guard: staff without access to an area go back to the dashboard. */
export async function requireArea(area: Area): Promise<Staff> {
  const staff = await getStaff();
  if (!AREA_ACCESS[area](staff.role)) redirect('/dashboard');
  return staff;
}
