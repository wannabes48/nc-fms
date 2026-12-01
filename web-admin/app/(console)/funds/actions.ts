'use server';
import { revalidatePath } from 'next/cache';
import { api, ApiError, describeError } from '@/lib/api';
import type { ActionState } from '@/lib/types';

const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

export async function saveFund(id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const scope = str(form, 'scope');
  const scopeId = str(form, `${scope}_id`);
  if (scope !== 'conference' && !scopeId) {
    return { ok: false, message: `Choose the ${scope} this fund is limited to.`, fieldErrors: { scope: `Choose a ${scope}.` } };
  }
  const payload = {
    name: str(form, 'name'),
    description: str(form, 'description') || null,
    kind: str(form, 'kind'),
    accounting_code: str(form, 'accounting_code'),
    sort_order: Number(str(form, 'sort_order')) || 100,
    starts_on: str(form, 'starts_on') || null,
    ends_on: str(form, 'ends_on') || null,
    is_active: form.get('is_active') === 'on',
    station: scope === 'station' ? Number(scopeId) : null,
    district: scope === 'district' ? Number(scopeId) : null,
    church: scope === 'church' ? Number(scopeId) : null,
  };
  try {
    await api(id ? `/api/categories/${id}/` : '/api/categories/', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
  } catch (e) {
    if (e instanceof ApiError) {
      const { message, fieldErrors } = describeError(e.body);
      return { ok: false, message: e.body ? message : e.message, fieldErrors };
    }
    return { ok: false, message: 'Could not save the fund.' };
  }
  revalidatePath('/funds');
  return { ok: true, message: id ? 'Fund updated.' : 'Fund created. Members can give to it straight away.' };
}

export async function setFundActive(id: number, active: boolean): Promise<ActionState> {
  try {
    await api(`/api/categories/${id}/`, { method: 'PATCH', body: JSON.stringify({ is_active: active }) });
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : 'Could not update the fund.' };
  }
  revalidatePath('/funds');
  return { ok: true, message: active ? 'Fund is open for giving.' : 'Fund closed. Past gifts are kept.' };
}
