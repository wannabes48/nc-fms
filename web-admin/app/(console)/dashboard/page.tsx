import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, BarChart3, Clock } from 'lucide-react';
import { api, getStaff, qs } from '@/lib/api';
import { formatKES, isoDay } from '@/lib/format';
import { isConferenceLevel } from '@/lib/roles';
import type { Analytics, Breakdown } from '@/lib/types';
import { Card, CardHeader, cx, EmptyState, PageHeader } from '@/components/ui';
import { RankedBars, WeeklyGivingChart } from '@/components/charts';

export const metadata: Metadata = { title: 'Dashboard' };

const PERIODS = [
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
  { key: '90d', label: '90 days', days: 90 },
  { key: 'ytd', label: 'This year', days: 0 },
] as const;

function periodRange(key: string) {
  const period = PERIODS.find((p) => p.key === key) ?? PERIODS[1];
  const to = new Date();
  const from = period.key === 'ytd' ? new Date(`${isoDay(to).slice(0, 4)}-01-01T00:00:00+03:00`) : new Date(to.getTime() - (period.days - 1) * 86400000);
  return { period, date_from: isoDay(from), date_to: isoDay(to) };
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <p className="text-[13px] font-medium text-muted">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-ink tabular">{value}</p>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </Card>
  );
}

function BreakdownTable({ rows, label, linkParam }: { rows: Breakdown[]; label: string; linkParam: string }) {
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-border bg-surface-alt text-left text-xs text-muted">
            <th className="px-5 py-2 font-medium">{label}</th>
            <th className="px-5 py-2 font-medium text-right">Gifts</th>
            <th className="px-5 py-2 font-medium text-right">Amount</th>
            <th className="px-5 py-2 font-medium text-right">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.id}-${r.name}`} className="border-b border-border last:border-0 hover:bg-surface-alt/60">
              <td className="px-5 py-2.5">
                {r.id ? <Link href={`/transactions${qs({ [linkParam]: r.id, status: 'COMPLETED' })}`} className="text-ink hover:text-primary hover:underline">{r.name}</Link> : r.name}
              </td>
              <td className="px-5 py-2.5 text-right tabular text-muted">{r.gifts.toLocaleString()}</td>
              <td className="px-5 py-2.5 text-right tabular font-medium">{formatKES(r.value)}</td>
              <td className="px-5 py-2.5 text-right tabular text-muted">{((r.value / total) * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const staff = await getStaff();
  const { period, date_from, date_to } = periodRange((await searchParams).period ?? '30d');
  const data = await api<Analytics>(`/api/analytics/${qs({ date_from, date_to })}`);
  const { kpis } = data;
  const conference = isConferenceLevel(staff.role);
  const growthUp = kpis.growth >= 0;

  return (
    <>
      <PageHeader
        title={`Good ${greeting()}, ${staff.first_name || staff.name}`}
        description={`Giving across ${staff.scope_name} for the ${period.key === 'ytd' ? 'year so far' : `last ${period.label}`}.`}
        actions={
          <nav className="inline-flex rounded-btn border border-border bg-surface p-0.5" aria-label="Period">
            {PERIODS.map((p) => (
              <Link
                key={p.key}
                href={`/dashboard?period=${p.key}`}
                aria-current={p.key === period.key ? 'true' : undefined}
                className={cx('rounded-[6px] px-3 py-1.5 text-[13px] font-medium', p.key === period.key ? 'bg-primary text-white' : 'text-muted hover:text-ink')}
              >
                {p.label}
              </Link>
            ))}
          </nav>
        }
      />

      {(data.review_count > 0 || data.pending_count > 0) && (
        <div className="mb-6 flex flex-wrap gap-3">
          {data.review_count > 0 && (
            <Link href="/transactions?status=REVIEW" className="inline-flex items-center gap-2 rounded-btn border border-warning/25 bg-warning-tint px-3 py-2 text-sm text-warning-ink hover:border-warning/50">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              <strong>{data.review_count}</strong> payment{data.review_count === 1 ? '' : 's'} need review
            </Link>
          )}
          {data.pending_count > 0 && (
            <Link href="/transactions?status=PENDING" className="inline-flex items-center gap-2 rounded-btn border border-border bg-surface px-3 py-2 text-sm text-muted hover:text-ink">
              <Clock className="h-4 w-4" aria-hidden />
              <strong className="text-ink">{data.pending_count}</strong> pending
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Kpi
          label="Total received"
          value={formatKES(kpis.total)}
          sub={kpis.total === 0 && kpis.growth === 0 ? undefined : (
            <span className={cx('inline-flex items-center gap-0.5 font-medium', growthUp ? 'text-primary' : 'text-danger')}>
              {growthUp ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
              {Math.abs(kpis.growth)}% <span className="font-normal text-muted ml-1">vs previous period</span>
            </span>
          )}
        />
        <Kpi label="Tithe" value={formatKES(kpis.tithe)} sub={kpis.total ? `${((kpis.tithe / kpis.total) * 100).toFixed(0)}% of total` : undefined} />
        <Kpi label="Offerings & campaigns" value={formatKES(kpis.offerings)} />
        <Kpi label="Members who gave" value={kpis.members.toLocaleString()} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
        <Card className="xl:col-span-2">
          <CardHeader title="Weekly giving" description="Completed gifts, last 8 weeks" />
          {data.weekly_data.some((w) => w.tithe + w.offering > 0)
            ? <WeeklyGivingChart data={data.weekly_data} />
            : <EmptyState icon={BarChart3} title="No completed gifts in the last 8 weeks" />}
        </Card>
        <Card>
          <CardHeader title="By fund" description="Where the money went this period" />
          {data.fund_breakdown.length ? <RankedBars rows={data.fund_breakdown} /> : <EmptyState icon={BarChart3} title="No completed gifts yet" />}
        </Card>
      </div>

      {conference && data.station_breakdown.length > 0 && (
        <Card className="mb-6">
          <CardHeader title="By station" />
          <BreakdownTable rows={data.station_breakdown} label="Station" linkParam="station_id" />
        </Card>
      )}
      {(conference || staff.role === 'DISTRICT_PASTOR') && data.church_breakdown.length > 0 && (
        <Card>
          <CardHeader title={conference ? 'Top churches' : 'Churches in your district'} />
          <BreakdownTable rows={data.church_breakdown} label="Church" linkParam="church_id" />
        </Card>
      )}
    </>
  );
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-KE', { hour: 'numeric', hour12: false, timeZone: 'Africa/Nairobi' }).format(new Date()));
  return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
}
