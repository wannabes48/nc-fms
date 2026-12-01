'use client';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompact, formatKES } from '@/lib/format';

// Series colours validated for colour-blind separation (see globals.css).
const TITHE = '#0F7A5C';
const OFFERING = '#C7821B';
const SINGLE = '#0F6E56';
const GRID = '#ECE9E0';
const AXIS_TEXT = '#6B6A62';

type Week = { time: string; week_start: string; tithe: number; offering: number };

function TooltipBox({ title, rows }: { title: string; rows: { label: string; value: number; color?: string }[] }) {
  return (
    <div className="rounded-btn border border-border bg-surface px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-ink mb-1">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-muted">
          {r.color && <span className="h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} aria-hidden />}
          <span>{r.label}</span>
          <span className="ml-auto pl-3 font-medium text-ink tabular">{formatKES(r.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function WeeklyGivingChart({ data }: { data: Week[] }) {
  const weekLabel = (iso: string) => new Date(iso).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
  return (
    <div>
      <div className="flex items-center gap-4 px-5 pb-2 text-xs text-muted" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: TITHE }} />Tithe</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: OFFERING }} />Offerings</span>
      </div>
      <div className="h-72 px-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 4 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="week_start" tickFormatter={weekLabel} tickLine={false} axisLine={{ stroke: GRID }} tick={{ fill: AXIS_TEXT, fontSize: 12 }} />
            <YAxis tickFormatter={(v: number) => formatCompact(v)} tickLine={false} axisLine={false} tick={{ fill: AXIS_TEXT, fontSize: 12 }} width={48} />
            <Tooltip
              cursor={{ fill: 'rgba(35,36,32,0.04)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const w = payload[0].payload as Week;
                return (
                  <TooltipBox
                    title={`Week of ${weekLabel(w.week_start)}`}
                    rows={[
                      { label: 'Tithe', value: w.tithe, color: TITHE },
                      { label: 'Offerings', value: w.offering, color: OFFERING },
                      { label: 'Total', value: w.tithe + w.offering },
                    ]}
                  />
                );
              }}
            />
            {/* Stacked; the surface-coloured stroke gives the 2px gap between segments. */}
            <Bar dataKey="tithe" stackId="g" fill={TITHE} maxBarSize={24} stroke="#fff" strokeWidth={1} />
            <Bar dataKey="offering" stackId="g" fill={OFFERING} maxBarSize={24} radius={[4, 4, 0, 0]} stroke="#fff" strokeWidth={1} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>Weekly giving, last 8 weeks</caption>
        <thead><tr><th>Week starting</th><th>Tithe</th><th>Offerings</th></tr></thead>
        <tbody>{data.map((w) => <tr key={w.week_start}><td>{w.week_start}</td><td>{formatKES(w.tithe)}</td><td>{formatKES(w.offering)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** Horizontal bars with the value at the tip; one series, so no legend. */
export function RankedBars({ rows, limit = 8 }: { rows: { name: string; value: number }[]; limit?: number }) {
  const shown = rows.slice(0, limit);
  const max = Math.max(...shown.map((r) => r.value), 1);
  return (
    <ul className="space-y-3 px-5 pb-5">
      {shown.map((r) => (
        <li key={r.name} className="group" title={`${r.name}: ${formatKES(r.value)}`}>
          <div className="flex items-baseline justify-between gap-3 text-sm mb-1">
            <span className="text-ink truncate">{r.name}</span>
            <span className="text-muted tabular shrink-0">{formatKES(r.value)}</span>
          </div>
          <div className="h-2.5 rounded-full bg-surface-alt overflow-hidden">
            <div className="h-full rounded-r-[4px] transition-[filter] group-hover:brightness-110" style={{ width: `${(r.value / max) * 100}%`, background: SINGLE }} />
          </div>
        </li>
      ))}
      {rows.length > limit && <li className="text-xs text-muted">+ {rows.length - limit} more</li>}
    </ul>
  );
}
