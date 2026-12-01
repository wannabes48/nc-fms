'use client';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { Pencil, Plus, UserCheck, UserX, Users } from 'lucide-react';
import { ROLE_LABELS, ROLES } from '@/lib/roles';
import type { ActionState, Church, District, Staff, StaffRole } from '@/lib/types';
import { buttonClass, Card, cx, EmptyState, Field, inputClass, Notice, Pill } from '@/components/ui';
import { Dialog, SubmitButton } from '@/components/ui/client';
import { createStaff, setStaffActive, updateStaff } from './actions';

type Lists = { districts: District[]; churches: Church[] };

export function StaffManager({ staff, meId, ...lists }: { staff: Staff[]; meId: number } & Lists) {
  const [editing, setEditing] = useState<Staff | 'new' | null>(null);
  const [flash, setFlash] = useState<ActionState>(null);

  return (
    <>
      <div className="flex justify-end mb-4">
        <button type="button" onClick={() => { setFlash(null); setEditing('new'); }} className={buttonClass('primary')}>
          <Plus className="h-4 w-4" aria-hidden /> Add staff member
        </button>
      </div>
      {flash && <div className="mb-4"><Notice tone={flash.ok ? 'success' : 'error'}>{flash.message}</Notice></div>}

      <Card>
        {staff.length === 0 ? (
          <EmptyState icon={Users} title="No staff yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Sees</th>
                  <th className="px-4 py-3 font-medium">Sign-in</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id} className={cx('border-b border-border last:border-0', !s.is_active && 'bg-surface-alt/50')}>
                    <td className="px-4 py-3">
                      <p className={cx('font-medium', !s.is_active && 'text-muted')}>{s.name}{s.id === meId && <span className="text-muted font-normal"> (you)</span>}</p>
                      <p className="text-xs text-muted">{s.email}</p>
                    </td>
                    <td className="px-4 py-3">{ROLE_LABELS[s.role] ?? 'No role'}</td>
                    <td className="px-4 py-3 text-muted">{s.scope_name}</td>
                    <td className="px-4 py-3">
                      {!s.is_active ? <Pill>Disabled</Pill> : s.web_login_linked ? <Pill tone="green">Active</Pill> : <Pill tone="amber">Not signed in yet</Pill>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => { setFlash(null); setEditing(s); }} className={buttonClass('ghost', 'sm')} aria-label={`Edit ${s.name}`}>
                          <Pencil className="h-4 w-4" aria-hidden /> Edit
                        </button>
                        {s.id !== meId && <AccessButton staff={s} onResult={setFlash} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add staff member' : `Edit ${editing?.name ?? ''}`}
        description={editing === 'new' ? 'They sign in to this dashboard with the email and password you set here.' : undefined} wide>
        {editing !== null && (
          <StaffForm key={editing === 'new' ? 'new' : editing.id} staff={editing === 'new' ? null : editing} isMe={editing !== 'new' && editing.id === meId}
            {...lists} onDone={(s) => { setFlash(s); setEditing(null); }} />
        )}
      </Dialog>
    </>
  );
}

function AccessButton({ staff, onResult }: { staff: Staff; onResult: (s: ActionState) => void }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (staff.is_active && !confirm(`Remove ${staff.name}'s access? They will be signed out and unable to sign in.`)) return;
        start(async () => onResult(await setStaffActive(staff.id, !staff.is_active)));
      }}
      className={cx(buttonClass('ghost', 'sm'), staff.is_active ? 'hover:text-danger' : 'hover:text-primary')}
    >
      {staff.is_active ? <><UserX className="h-4 w-4" aria-hidden /> Disable</> : <><UserCheck className="h-4 w-4" aria-hidden /> Enable</>}
    </button>
  );
}

function StaffForm({ staff, isMe, districts, churches, onDone }: { staff: Staff | null; isMe: boolean; onDone: (s: ActionState) => void } & Lists) {
  const [state, action] = useActionState(staff ? updateStaff.bind(null, staff.id) : createStaff, null);
  const [role, setRole] = useState<StaffRole>(staff?.role ?? 'LOCAL_CLERK');
  useEffect(() => { if (state?.ok) onDone(state); }, [state, onDone]);
  const err = state?.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-4">
      {state && !state.ok && <Notice tone="error">{state.message}</Notice>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="First name" htmlFor="first_name" error={err.first_name}>
          <input id="first_name" name="first_name" required defaultValue={staff?.first_name} className={inputClass} />
        </Field>
        <Field label="Last name" htmlFor="last_name" error={err.last_name}>
          <input id="last_name" name="last_name" required defaultValue={staff?.last_name} className={inputClass} />
        </Field>
        {!staff && (
          <>
            <Field label="Email" htmlFor="email" error={err.email} hint="Used to sign in.">
              <input id="email" name="email" type="email" required className={inputClass} />
            </Field>
            <Field label="Phone" htmlFor="phone_number" error={err.phone_number} hint="If they already give through the app, use that number.">
              <input id="phone_number" name="phone_number" type="tel" required placeholder="0712 345 678" className={inputClass} />
            </Field>
            <Field label="Temporary password" htmlFor="password" error={err.password} hint="At least 8 characters. Ask them to change it after signing in." className="sm:col-span-2">
              <input id="password" name="password" type="text" required minLength={8} autoComplete="new-password" className={`${inputClass} font-mono`} />
            </Field>
          </>
        )}
      </div>

      <fieldset>
        <legend className="block text-[13px] font-medium text-ink mb-2">Role</legend>
        {isMe ? (
          <>
            <input type="hidden" name="role" value={role} />
            <p className="text-sm text-muted">{ROLE_LABELS[role]}. You can&apos;t change your own role.</p>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <label key={r} className="cursor-pointer rounded-btn border border-border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-tint">
                <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} className="sr-only" />
                <span className="font-medium block">{ROLE_LABELS[r]}</span>
                <span className="text-xs text-muted">
                  {{ CONFERENCE_ADMIN: 'Everything, including staff and organization.', CONFERENCE_TREASURER: 'All giving and fund management.',
                     DISTRICT_PASTOR: 'Giving in one district.', LOCAL_CLERK: 'Giving in one church.' }[r]}
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      {role === 'DISTRICT_PASTOR' && (
        <Field label="District" htmlFor="district_id" error={err.district_id}>
          <select id="district_id" name="district_id" required defaultValue={staff?.district_id ?? ''} className={inputClass}>
            <option value="">Choose…</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.station_name}</option>)}
          </select>
        </Field>
      )}
      {role === 'LOCAL_CLERK' && (
        <Field label="Church" htmlFor="church_id" error={err.church_id}>
          <select id="church_id" name="church_id" required defaultValue={staff?.church_id ?? ''} className={inputClass}>
            <option value="">Choose…</option>
            {churches.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.district_name}</option>)}
          </select>
        </Field>
      )}

      <div className="flex justify-end border-t border-border pt-4">
        <SubmitButton pendingLabel="Saving…">{staff ? 'Save changes' : 'Add staff member'}</SubmitButton>
      </div>
    </form>
  );
}
