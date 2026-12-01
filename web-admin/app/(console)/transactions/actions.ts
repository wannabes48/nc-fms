'use server';
import { revalidatePath } from 'next/cache';
import { api, ApiError } from '@/lib/api';
import type { ActionState } from '@/lib/types';

export async function recheckTransaction(reference: string, _prev: ActionState): Promise<ActionState> {
  try {
    const r = await api<{ status: string }>(`/api/transactions/${encodeURIComponent(reference)}/recheck/`, { method: 'POST' });
    revalidatePath(`/transactions/${reference}`);
    return { ok: true, message: `Checked with the payment gateway. Status is now ${r.status.toLowerCase()}.` };
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : 'Could not check with the gateway.' };
  }
}

export async function resolveTransaction(reference: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  try {
    await api(`/api/transactions/${encodeURIComponent(reference)}/resolve/`, {
      method: 'POST',
      body: JSON.stringify({ status: form.get('status'), note: String(form.get('note') ?? '').trim() }),
    });
    revalidatePath(`/transactions/${reference}`);
    revalidatePath('/transactions');
    return { ok: true, message: 'Resolved.' };
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : 'Could not resolve this payment.' };
  }
}
