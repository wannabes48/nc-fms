'use client';
import { useActionState, useEffect, useMemo, useState } from 'react';
import { Building2, Church as ChurchIcon, MapPinned, Pencil, Plus, Search } from 'lucide-react';
import type { ActionState, Church, District, Station } from '@/lib/types';
import { buttonClass, Card, cx, EmptyState, Field, inputClass, Notice, Pill } from '@/components/ui';
import { Dialog, SubmitButton } from '@/components/ui/client';
import { saveUnit } from './actions';

type Kind = 'stations' | 'districts' | 'churches';
type Editing = { kind: Kind; item: Station | District | Church | null } | null;
const SINGULAR: Record<Kind, string> = { stations: 'station', districts: 'district', churches: 'church' };

export function OrganizationManager({ stations, districts, churches }: { stations: Station[]; districts: District[]; churches: Church[] }) {
  const [tab, setTab] = useState<Kind>('churches');
  const [editing, setEditing] = useState<Editing>(null);
  const [flash, setFlash] = useState<ActionState>(null);
  const [query, setQuery] = useState('');
  const [parent, setParent] = useState('');

  const tabs: { key: Kind; label: string; icon: React.ElementType; count: number }[] = [
    { key: 'stations', label: 'Stations', icon: MapPinned, count: stations.length },
    { key: 'districts', label: 'Districts', icon: Building2, count: districts.length },
    { key: 'churches', label: 'Churches', icon: ChurchIcon, count: churches.length },
  ];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (s: string) => !q || s.toLowerCase().includes(q);
    if (tab === 'stations') {
      return stations.filter((s) => match(s.name)).map((s) => ({
        item: s, name: s.name, meta: `${districts.filter((d) => d.station === s.id).length} districts`, active: true,
      }));
    }
    if (tab === 'districts') {
      return districts.filter((d) => (!parent || String(d.station) === parent) && match(d.name)).map((d) => ({
        item: d, name: d.name, meta: `${d.station_name} · ${churches.filter((c) => c.district === d.id).length} churches`, active: true,
      }));
    }
    return churches.filter((c) => (!parent || String(c.district) === parent) && (match(c.name) || match(c.district_name))).map((c) => ({
      item: c, name: c.name, meta: `${c.district_name} · ${c.station_name}`, active: c.is_active,
    }));
  }, [tab, query, parent, stations, districts, churches]);

  return (
    <>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="inline-flex rounded-btn border border-border bg-surface p-0.5 self-start" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => { setTab(t.key); setParent(''); setQuery(''); }}
              className={cx('inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-[13px] font-medium', tab === t.key ? 'bg-primary text-white' : 'text-muted hover:text-ink')}>
              <t.icon className="h-4 w-4" aria-hidden />{t.label} <span className={tab === t.key ? 'text-white/80' : 'text-faint'}>{t.count}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {tab !== 'stations' && (
            <select value={parent} onChange={(e) => setParent(e.target.value)} aria-label="Filter" className={`${inputClass} w-52`}>
              <option value="">{tab === 'districts' ? 'All stations' : 'All districts'}</option>
              {(tab === 'districts' ? stations : districts).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${tab}`} aria-label={`Search ${tab}`} className={`${inputClass} pl-9 w-52`} />
          </div>
          <button type="button" onClick={() => { setFlash(null); setEditing({ kind: tab, item: null }); }} className={buttonClass('primary')}>
            <Plus className="h-4 w-4" aria-hidden /> Add {SINGULAR[tab]}
          </button>
        </div>
      </div>

      {flash && <div className="mb-4"><Notice tone={flash.ok ? 'success' : 'error'}>{flash.message}</Notice></div>}

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={Building2} title={`No ${tab} found`} />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.item.id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className={cx('font-medium truncate', !r.active && 'text-muted')}>{r.name}</p>
                  <p className="text-xs text-muted truncate">{r.meta}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!r.active && <Pill>Hidden from members</Pill>}
                  <button type="button" onClick={() => { setFlash(null); setEditing({ kind: tab, item: r.item }); }} className={buttonClass('ghost', 'sm')} aria-label={`Edit ${r.name}`}>
                    <Pencil className="h-4 w-4" aria-hidden /> Edit
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing ? `${editing.item ? 'Edit' : 'Add'} ${SINGULAR[editing.kind]}` : ''}>
        {editing && (
          <UnitForm
            key={`${editing.kind}-${editing.item?.id ?? 'new'}`}
            editing={editing}
            stations={stations}
            districts={districts}
            onDone={(s) => { setFlash(s); setEditing(null); }}
          />
        )}
      </Dialog>
    </>
  );
}

function UnitForm({ editing, stations, districts, onDone }:
  { editing: NonNullable<Editing>; stations: Station[]; districts: District[]; onDone: (s: ActionState) => void }) {
  const { kind, item } = editing;
  const [state, action] = useActionState(saveUnit.bind(null, kind, item?.id ?? null), null);
  useEffect(() => { if (state?.ok) onDone(state); }, [state, onDone]);
  const err = state?.fieldErrors ?? {};

  return (
    <form action={action} className="space-y-4">
      {state && !state.ok && <Notice tone="error">{state.message}</Notice>}
      <Field label="Name" htmlFor="unit-name" error={err.name}>
        <input id="unit-name" name="name" required maxLength={100} defaultValue={item?.name} className={inputClass} autoFocus />
      </Field>
      {kind === 'districts' && (
        <Field label="Station" htmlFor="parent" error={err.station}>
          <select id="parent" name="parent" required defaultValue={(item as District | null)?.station ?? ''} className={inputClass}>
            <option value="">Choose…</option>
            {stations.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
      )}
      {kind === 'churches' && (
        <>
          <Field label="District" htmlFor="parent" error={err.district}>
            <select id="parent" name="parent" required defaultValue={(item as Church | null)?.district ?? ''} className={inputClass}>
              <option value="">Choose…</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.station_name}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="is_active" defaultChecked={(item as Church | null)?.is_active ?? true} className="h-4 w-4 accent-primary" />
            Members can choose this church
          </label>
        </>
      )}
      <div className="flex justify-end border-t border-border pt-4">
        <SubmitButton pendingLabel="Saving…">{item ? 'Save changes' : 'Add'}</SubmitButton>
      </div>
    </form>
  );
}
