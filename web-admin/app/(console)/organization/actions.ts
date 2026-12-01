'use server';
import { revalidatePath } from 'next/cache';
import { api, ApiError, describeError } from '@/lib/api';
import type { ActionState } from '@/lib/types';

type Kind = 'stations' | 'districts' | 'churches';
const LABEL: Record<Kind, string> = { stations: 'Station', districts: 'District', churches: 'Church' };

export async function saveUnit(kind: Kind, id: number | null, _prev: ActionState, form: FormData): Promise<ActionState> {
  const body: Record<string, unknown> = { name: String(form.get('name') ?? '').trim() };
  if (kind === 'districts') body.station = Number(form.get('parent'));
  if (kind === 'churches') {
    body.district = Number(form.get('parent'));
    body.is_active = form.get('is_active') === 'on';
  }
  try {
    await api(`/api/${kind}/${id ? `${id}/` : ''}`, { method: id ? 'PATCH' : 'POST', body: JSON.stringify(body) });
  } catch (e) {
    if (e instanceof ApiError && e.body) {
      const { message, fieldErrors } = describeError(e.body);
      return { ok: false, message: /unique/i.test(message) ? `That ${LABEL[kind].toLowerCase()} already exists.` : message, fieldErrors };
    }
    return { ok: false, message: e instanceof ApiError ? e.message : 'Could not save.' };
  }
  revalidatePath('/organization');
  return { ok: true, message: `${LABEL[kind]} ${id ? 'updated' : 'added'}.` };
}
