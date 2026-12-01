import type { Metadata } from 'next';
import Link from 'next/link';
import Form from 'next/form';
import { ChevronLeft, ChevronRight, Download, ReceiptText, Search } from 'lucide-react';
import { api, getStaff, qs } from '@/lib/api';
import { formatDateTime, formatKES } from '@/lib/format';
import { isConferenceLevel } from '@/lib/roles';
import type { Church, District, Fund, Page, Station, Transaction } from '@/lib/types';
import { buttonClass, ButtonLink, Card, cx, EmptyState, inputClass, PageHeader, STATUS_LABELS, StatusBadge } from '@/components/ui';

export const metadata: Metadata = { title: 'Transactions' };

const PAGE_SIZES = [10, 25, 50, 100];
const FILTER_KEYS = ['status', 'search', 'date_from', 'date_to', 'station_id', 'district_id', 'church_id', 'category_id', 'ordering', 'page_size'] as const;
type Params = Partial<Record<(typeof FILTER_KEYS)[number] | 'page', string>>;

export default async function TransactionsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const staff = await getStaff();
  const conference = isConferenceLevel(staff.role);
  const pastor = staff.role === 'DISTRICT_PASTOR';

  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = PAGE_SIZES.includes(Number(params.page_size)) ? Number(params.page_size) : 25;
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params[k] ?? ''])) as Record<(typeof FILTER_KEYS)[number], string>;
  const status = filters.status || 'ALL';

  // The API scopes results to the caller's role; these lists only feed the filter menus.
  const [data, funds, stations, districts, churches] = await Promise.all([
    api<Page<Transaction>>(`/api/transactions/${qs({ ...filters, status, page, page_size: pageSize })}`),
    api<Fund[]>('/api/categories/'),
    conference ? api<Station[]>('/api/stations/') : Promise.resolve([] as Station[]),
    conference ? api<District[]>('/api/districts/') : Promise.resolve([] as District[]),
    conference || pastor ? api<Church[]>(`/api/churches/${qs({ district_id: pastor ? staff.district_id : undefined })}`) : Promise.resolve([] as Church[]),
  ]);

  const totalPages = Math.max(1, Math.ceil(data.count / pageSize));
  const pageHref = (p: number) => `/transactions${qs({ ...filters, page: p > 1 ? p : undefined })}`;
  const exportHref = (file: 'csv' | 'xlsx') => `/transactions/export${qs({ ...filters, status, file })}`;
  const first = data.count ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, data.count);

  return (
    <>
      <PageHeader
        title="Transactions"
        description={`Every M-Pesa gift in ${staff.scope_name}, newest first.`}
        actions={
          <>
            <a href={exportHref('csv')} className={buttonClass('secondary', 'sm')}><Download className="h-4 w-4" aria-hidden />CSV</a>
            <a href={exportHref('xlsx')} className={buttonClass('secondary', 'sm')}><Download className="h-4 w-4" aria-hidden />Excel</a>
          </>
        }
      />

      <Card className="mb-4 p-4">
        <Form action="/transactions" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <label className="lg:col-span-2">
            <span className="sr-only">Search</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" aria-hidden />
              <input name="search" defaultValue={filters.search} placeholder="Name, phone, M-Pesa code or reference" className={`${inputClass} pl-9`} />
            </div>
          </label>
          <Select name="status" label="Status" value={filters.status} options={[['', 'All statuses'], ...Object.entries(STATUS_LABELS)]} />
          <Select name="category_id" label="Fund" value={filters.category_id} options={[['', 'All funds'], ...funds.map((f) => [String(f.id), f.name] as [string, string])]} />
          <label className="block">
            <span className="block text-xs text-muted mb-1">From</span>
            <input type="date" name="date_from" defaultValue={filters.date_from} className={inputClass} />
          </label>
          <label className="block">
            <span className="block text-xs text-muted mb-1">To</span>
            <input type="date" name="date_to" defaultValue={filters.date_to} className={inputClass} />
          </label>
          {conference && (
            <>
              <Select name="station_id" label="Station" value={filters.station_id} options={[['', 'All stations'], ...stations.map((s) => [String(s.id), s.name] as [string, string])]} />
              <Select name="district_id" label="District" value={filters.district_id} options={[['', 'All districts'], ...districts.map((d) => [String(d.id), d.name] as [string, string])]} />
            </>
          )}
          {(conference || pastor) && (
            <Select name="church_id" label="Church" value={filters.church_id} options={[['', 'All churches'], ...churches.map((c) => [String(c.id), conference ? `${c.name} · ${c.district_name}` : c.name] as [string, string])]} />
          )}
          <Select name="ordering" label="Sort by" value={filters.ordering} options={[['', 'Newest first'], ['created_at', 'Oldest first'], ['-amount', 'Largest amount'], ['amount', 'Smallest amount']]} />
          <input type="hidden" name="page_size" value={params.page_size ?? ''} />
          <div className="flex gap-2">
            <button type="submit" className={buttonClass('primary')}>Apply</button>
            <Link href="/transactions" className={buttonClass('ghost')}>Clear</Link>
          </div>
        </Form>
      </Card>

      <Card>
        {data.results.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No transactions match">Try widening the dates or clearing the filters.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt text-left text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Member</th>
                  {staff.role !== 'LOCAL_CLERK' && <th className="px-4 py-3 font-medium">Church</th>}
                  <th className="px-4 py-3 font-medium">Funds</th>
                  <th className="px-4 py-3 font-medium">M-Pesa code</th>
                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.results.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-0 hover:bg-surface-alt/60">
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      <Link href={`/transactions/${encodeURIComponent(t.reference)}`} className="hover:text-primary hover:underline">{formatDateTime(t.created_at)}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{t.member_name}</p>
                      <p className="text-xs text-muted tabular">{t.phone_display}</p>
                    </td>
                    {staff.role !== 'LOCAL_CLERK' && (
                      <td className="px-4 py-3">
                        <p className="text-ink">{t.church_name ?? '—'}</p>
                        {t.district_name && <p className="text-xs text-muted">{t.district_name}</p>}
                      </td>
                    )}
                    <td className="px-4 py-3 text-muted max-w-56">
                      {t.allocations.map((a) => a.category_name).join(', ')}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{t.mpesa_receipt_number || <span className="text-faint">—</span>}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular whitespace-nowrap">{formatKES(t.total_amount)}</td>
                    <td className="px-4 py-3">
                      <Link href={`/transactions/${encodeURIComponent(t.reference)}`} aria-label={`Open ${t.reference}`}>
                        <StatusBadge status={t.status} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm">
          <p className="text-muted tabular">
            {data.count ? <>Showing <strong className="text-ink">{first.toLocaleString()}–{last.toLocaleString()}</strong> of {data.count.toLocaleString()}</> : 'No results'}
          </p>
          <div className="flex items-center gap-3">
            <nav className="flex items-center gap-1 text-xs text-muted" aria-label="Rows per page">
              Rows:
              {PAGE_SIZES.map((s) => (
                <Link key={s} href={`/transactions${qs({ ...filters, page_size: s })}`} className={cx('rounded px-1.5 py-0.5', s === pageSize ? 'bg-primary-tint text-primary-deep font-semibold' : 'hover:text-ink')}>{s}</Link>
              ))}
            </nav>
            <nav className="flex items-center gap-1" aria-label="Pagination">
              {page > 1 ? <ButtonLink href={pageHref(page - 1)} size="sm" aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></ButtonLink>
                : <span className={`${buttonClass('secondary', 'sm')} opacity-40`} aria-hidden><ChevronLeft className="h-4 w-4" /></span>}
              <span className="px-2 tabular text-muted">Page {page} of {totalPages}</span>
              {page < totalPages ? <ButtonLink href={pageHref(page + 1)} size="sm" aria-label="Next page"><ChevronRight className="h-4 w-4" /></ButtonLink>
                : <span className={`${buttonClass('secondary', 'sm')} opacity-40`} aria-hidden><ChevronRight className="h-4 w-4" /></span>}
            </nav>
          </div>
        </div>
      </Card>
    </>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="block text-xs text-muted mb-1">{label}</span>
      <select name={name} defaultValue={value} className={inputClass}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
