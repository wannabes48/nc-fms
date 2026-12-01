'use client';
import { useActionState, useEffect, useMemo, useOptimistic, useState, useTransition } from 'react';
import { CalendarRange, Pencil, Plus, Search, Wallet } from 'lucide-react';
import type { ActionState, Church, District, Fund, FundKind, Station } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { buttonClass, Card, cx, EmptyState, Field, inputClass, Notice, Pill } from '@/components/ui';
import { Dialog, SubmitButton } from '@/components/ui/client';
import { saveFund, setFundActive } from './actions';

const KINDS: { value: FundKind; label: string; hint: string }[] = [
  { value: 'TITHE', label: 'Tithe', hint: 'Counted as tithe in every report.' },
  { value: 'OFFERING', label: 'Offering', hint: 'A regular offering, open year-round.' },
  { value: 'CAMPAIGN', label: 'Campaign', hint: 'Time-limited appeal; set start and end dates.' },
  { value: 'OTHER', label: 'Other', hint: 'Member must describe what the gift is for.' },
];
const KIND_TONE: Record<FundKind, 'green' | 'blue' | 'amber' | 'neutral'> = { TITHE: 'green', OFFERING: 'blue', CAMPAIGN: 'amber', OTHER: 'neutral' };

type Filter = 'all' | 'active' | 'inactive';
type Lists = { stations: Station[]; districts: District[]; churches: Church[] };

export function FundsManager({ funds, ...lists }: { funds: Fund[] } & Lists) {
  const [editing, setEditing] = useState<Fund | 'new' | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [flash, setFlash] = useState<ActionState>(null);

  const counts = { all: funds.length, active: funds.filter((f) => f.is_active).length, inactive: funds.filter((f) => !f.is_active).length };
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return funds.filter((f) =>
      (filter === 'all' || (filter === 'active') === f.is_active) &&
      (!q || f.name.toLowerCase().includes(q) || f.accounting_code.toLowerCase().includes(q) || f.scope_label.toLowerCase().includes(q)),
    );
  }, [funds, filter, query]);

  return (
    <>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-btn border border-border bg-surface p-0.5" role="tablist">
            {(['all', 'active', 'inactive'] as Filter[]).map((f) => (
              <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
                className={cx('rounded-[6px] px-3 py-1.5 text-[13px] font-medium capitalize', filter === f ? 'bg-primary text-white' : 'text-muted hover:text-ink')}>
                {f} <span className={filter === f ? 'text-white/80' : 'text-faint'}>{counts[f]}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search funds" aria-label="Search funds" className={`${inputClass} pl-9 w-60`} />
          </div>
        </div>
        <button type="button" onClick={() => { setFlash(null); setEditing('new'); }} className={buttonClass('primary')}>
          <Plus className="h-4 w-4" aria-hidden /> New fund
        </button>
      </div>

      {flash && <div className="mb-4"><Notice tone={flash.ok ? 'success' : 'error'}>{flash.message}</Notice></div>}

      <Card>
        {shown.length === 0 ? (
          <EmptyState icon={Wallet} title={funds.length ? 'No funds match' : 'No funds yet'}>
            {funds.length ? 'Try another search or filter.' : 'Create Tithe first, then the offerings your churches collect.'}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Fund</th>
                  <th className="px-4 py-3 font-medium">Kind</th>
                  <th className="px-4 py-3 font-medium">Open to</th>
                  <th className="px-4 py-3 font-medium">Dates</th>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Open for giving</th>
                  <th className="px-4 py-3"><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((f) => (
                  <tr key={f.id} className={cx('border-b border-border last:border-0', !f.is_active && 'bg-surface-alt/50')}>
                    <td className="px-4 py-3">
                      <p className={cx('font-medium', f.is_active ? 'text-ink' : 'text-muted')}>{f.name}</p>
                      {f.description && <p className="text-xs text-muted line-clamp-1 max-w-72">{f.description}</p>}
                    </td>
                    <td className="px-4 py-3"><Pill tone={KIND_TONE[f.kind]}>{KINDS.find((k) => k.value === f.kind)?.label}</Pill></td>
                    <td className="px-4 py-3 text-muted">{f.scope_label}</td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">
                      {f.starts_on || f.ends_on ? (
                        <span className="inline-flex items-center gap-1.5"><CalendarRange className="h-3.5 w-3.5" aria-hidden />{formatDate(f.starts_on)} – {formatDate(f.ends_on)}</span>
                      ) : 'Always'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{f.accounting_code || '—'}</td>
                    <td className="px-4 py-3"><ActiveToggle fund={f} onResult={setFlash} /></td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => { setFlash(null); setEditing(f); }} className={buttonClass('ghost', 'sm')} aria-label={`Edit ${f.name}`}>
                        <Pencil className="h-4 w-4" aria-hidden /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New fund' : `Edit ${editing?.name ?? ''}`}
        description="Members see the name and description when they give."
        wide
      >
        {editing !== null && (
          <FundForm
            key={editing === 'new' ? 'new' : editing.id}
            fund={editing === 'new' ? null : editing}
            {...lists}
            onDone={(s) => { setFlash(s); setEditing(null); }}
          />
        )}
      </Dialog>
    </>
  );
}

function ActiveToggle({ fund, onResult }: { fund: Fund; onResult: (s: ActionState) => void }) {
  const [pending, start] = useTransition();
  // Flips instantly; falls back to the server value if the update fails.
  const [optimistic, setOptimistic] = useOptimistic(fund.is_active);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={optimistic}
      aria-label={`${fund.name} open for giving`}
      disabled={pending}
      onClick={() => {
        const next = !optimistic;
        start(async () => {
          setOptimistic(next);
          onResult(await setFundActive(fund.id, next));
        });
      }}
      className={cx('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60', optimistic ? 'bg-primary' : 'bg-border-strong')}
    >
      <span className={cx('inline-block h-5 w-5 rounded-full bg-white shadow transition-transform', optimistic ? 'translate-x-5.5' : 'translate-x-0.5')} />
    </button>
  );
}

function scopeOf(f: Fund | null): 'conference' | 'station' | 'district' | 'church' {
  if (f?.church) return 'church';
  if (f?.district) return 'district';
  if (f?.station) return 'station';
  return 'conference';
}

function FundForm({ fund, stations, districts, churches, onDone }: { fund: Fund | null; onDone: (s: ActionState) => void } & Lists) {
  const [state, action] = useActionState(saveFund.bind(null, fund?.id ?? null), null);
  const [kind, setKind] = useState<FundKind>(fund?.kind ?? 'OFFERING');
  const [scope, setScope] = useState(scopeOf(fund));
  useEffect(() => { if (state?.ok) onDone(state); }, [state, onDone]);
  const err = state?.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-5">
      {state && !state.ok && <Notice tone="error">{state.message}</Notice>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Name" htmlFor="name" error={err.name} className="sm:col-span-2">
          <input id="name" name="name" required maxLength={100} defaultValue={fund?.name} className={inputClass} placeholder="e.g. Camp Meeting Offering" />
        </Field>
        <Field label="Description" htmlFor="description" hint="Optional. Shown to members under the name." className="sm:col-span-2">
          <textarea id="description" name="description" rows={2} defaultValue={fund?.description ?? ''} className={`${inputClass} h-auto py-2`} />
        </Field>
      </div>

      <fieldset>
        <legend className="block text-[13px] font-medium text-ink mb-2">Kind</legend>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {KINDS.map((k) => (
            <label key={k.value} className="cursor-pointer rounded-btn border border-border p-2.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-tint">
              <input type="radio" name="kind" value={k.value} checked={kind === k.value} onChange={() => setKind(k.value)} className="sr-only" />
              <span className="font-medium">{k.label}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-muted mt-1.5">{KINDS.find((k) => k.value === kind)?.hint}</p>
      </fieldset>

      <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Open to" htmlFor="scope" error={err.scope}>
          <select id="scope" name="scope" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className={inputClass}>
            <option value="conference">Whole conference</option>
            <option value="station">One station</option>
            <option value="district">One district</option>
            <option value="church">One church</option>
          </select>
        </Field>
        {scope === 'station' && (
          <Field label="Station" htmlFor="station_id">
            <select id="station_id" name="station_id" defaultValue={fund?.station ?? ''} required className={inputClass}>
              <option value="">Choose…</option>
              {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        )}
        {scope === 'district' && (
          <Field label="District" htmlFor="district_id">
            <select id="district_id" name="district_id" defaultValue={fund?.district ?? ''} required className={inputClass}>
              <option value="">Choose…</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.station_name}</option>)}
            </select>
          </Field>
        )}
        {scope === 'church' && (
          <Field label="Church" htmlFor="church_id">
            <select id="church_id" name="church_id" defaultValue={fund?.church ?? ''} required className={inputClass}>
              <option value="">Choose…</option>
              {churches.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.district_name}</option>)}
            </select>
          </Field>
        )}
      </fieldset>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Field label="Starts" htmlFor="starts_on" error={err.starts_on}>
          <input id="starts_on" name="starts_on" type="date" defaultValue={fund?.starts_on ?? ''} className={inputClass} />
        </Field>
        <Field label="Ends" htmlFor="ends_on" error={err.ends_on}>
          <input id="ends_on" name="ends_on" type="date" defaultValue={fund?.ends_on ?? ''} required={kind === 'CAMPAIGN'} className={inputClass} />
        </Field>
        <Field label="Accounting code" htmlFor="accounting_code" error={err.accounting_code}>
          <input id="accounting_code" name="accounting_code" maxLength={40} defaultValue={fund?.accounting_code} className={inputClass} />
        </Field>
        <Field label="Display order" htmlFor="sort_order" hint="Lower shows first.">
          <input id="sort_order" name="sort_order" type="number" min={0} defaultValue={fund?.sort_order ?? 100} className={inputClass} />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_active" defaultChecked={fund?.is_active ?? true} className="h-4 w-4 accent-primary" />
        Open for giving
      </label>

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <SubmitButton pendingLabel="Saving…">{fund ? 'Save changes' : 'Create fund'}</SubmitButton>
      </div>
    </form>
  );
}
