'use server';
import { revalidatePath } from 'next/cache';
import { api, ApiError, describeError } from '@/lib/api';
import type { ActionState } from '@/lib/types';

const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

function failure(e: unknown, fallback: string): ActionState {
  if (e instanceof ApiError && e.body) {
    const { message, fieldErrors } = describeError(e.body);
    return { ok: false, message, fieldErrors };
  }
  return { ok: false, message: e instanceof ApiError ? e.message : fallback };
}

export async function createStaff(_prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    const r = await api<{ auth_account: 'created' | 'exists' | 'not_configured' }>('/api/staff/', {
      method: 'POST',
      body: JSON.stringify({
        first_name: str(form, 'first_name'),
        last_name: str(form, 'last_name'),
        email: str(form, 'email'),
        phone_number: str(form, 'phone_number'),
        password: String(form.get('password') ?? ''),
        role: str(form, 'role'),
        church_id: str(form, 'church_id') || null,
        district_id: str(form, 'district_id') || null,
      }),
    });
    revalidatePath('/staff');
    const note = {
      created: 'They can sign in now with the email and password you set.',
      exists: 'They already had a sign-in account; it links on their first sign-in.',
      not_configured: 'Create their sign-in in Supabase (Authentication → Users) with the same email.',
    }[r.auth_account];
    return { ok: true, message: `Staff member added. ${note}` };
  } catch (e) {
    return failure(e, 'Could not add the staff member.');
  }
}

export async function updateStaff(id: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await api(`/api/staff/${id}/`, {
      method: 'PATCH',
      body: JSON.stringify({
        first_name: str(form, 'first_name'),
        last_name: str(form, 'last_name'),
        role: str(form, 'role'),
        church_id: str(form, 'church_id') || null,
        district_id: str(form, 'district_id') || null,
      }),
    });
  } catch (e) {
    return failure(e, 'Could not save changes.');
  }
  revalidatePath('/staff');
  return { ok: true, message: 'Changes saved.' };
}

export async function setStaffActive(id: number, active: boolean): Promise<ActionState> {
  try {
    await api(`/api/staff/${id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: active }) });
  } catch (e) {
    return failure(e, 'Could not change access.');
  }
  revalidatePath('/staff');
  return { ok: true, message: active ? 'Access restored.' : 'Access removed. They can no longer sign in.' };
}
