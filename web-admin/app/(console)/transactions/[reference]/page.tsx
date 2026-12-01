import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { api, ApiError, getStaff } from '@/lib/api';
import { formatDateTime, formatKES } from '@/lib/format';
import { canResolveReview } from '@/lib/roles';
import type { Transaction } from '@/lib/types';
import { Card, CardHeader, Notice, StatusBadge } from '@/components/ui';
import { RecheckButton, ResolveForm } from './TransactionActions';

type Props = { params: Promise<{ reference: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).reference) };
}

export default async function TransactionDetailPage({ params }: Props) {
  const reference = decodeURIComponent((await params).reference);
  const staff = await getStaff();
  let tx: Transaction;
  try {
    tx = await api<Transaction>(`/api/transactions/${encodeURIComponent(reference)}/`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }

  const rows: [string, React.ReactNode][] = [
    ['Reference', <span key="r" className="font-mono">{tx.reference}</span>],
    ['M-Pesa code', tx.mpesa_receipt_number ? <span key="m" className="font-mono">{tx.mpesa_receipt_number}</span> : '—'],
    ['Member', tx.member_name],
    ['Phone', tx.phone_display],
    ['Church', [tx.church_name, tx.district_name, tx.station_name].filter(Boolean).join(' · ') || '—'],
    ['Started', formatDateTime(tx.created_at)],
    ['Paid', formatDateTime(tx.paid_at)],
    ['Gateway', `${tx.provider ?? 'paystack'}${tx.provider_reference ? ` · ${tx.provider_reference}` : ''}`],
    ['Last checked', formatDateTime(tx.last_checked_at)],
  ];

  return (
    <>
      <Link href="/transactions" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-primary mb-4">
        <ArrowLeft className="h-4 w-4" /> All transactions
      </Link>
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <h1 className="text-2xl font-bold tracking-tight tabular">{formatKES(tx.total_amount)}</h1>
        <StatusBadge status={tx.status} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-6">
          <Card>
            <CardHeader title="Split by fund" />
            <table className="w-full text-sm">
              <tbody>
                {tx.allocations.map((a) => (
                  <tr key={a.category_id} className="border-t border-border">
                    <td className="px-5 py-3">
                      <p className="font-medium">{a.category_name}</p>
                      {a.custom_description && <p className="text-xs text-muted">“{a.custom_description}”</p>}
                    </td>
                    <td className="px-5 py-3 text-right tabular">{formatKES(a.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-border bg-surface-alt font-semibold">
                  <td className="px-5 py-3">Total</td>
                  <td className="px-5 py-3 text-right tabular">{formatKES(tx.total_amount)}</td>
                </tr>
              </tbody>
            </table>
          </Card>

          {tx.status === 'REVIEW' && (
            <Card>
              <CardHeader title="Needs review" description="Money arrived but did not match what the member pledged." />
              <div className="px-5 pb-5 space-y-4">
                <Notice tone="warning">
                  <span className="inline-flex items-start gap-2"><AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />{tx.failure_reason}</span>
                </Notice>
                {canResolveReview(staff.role)
                  ? <ResolveForm reference={tx.reference} />
                  : <p className="text-sm text-muted">The conference treasurer will resolve this payment.</p>}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <dl className="px-5 pb-5 space-y-3 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted shrink-0">{k}</dt>
                  <dd className="text-right text-ink break-all">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          {tx.status === 'FAILED' && tx.failure_reason && <Notice tone="error">{tx.failure_reason}</Notice>}
          {tx.status === 'PENDING' && (
            <Card className="p-5">
              <p className="text-sm text-muted mb-3">Still waiting for M-Pesa. If the member says they paid, check the gateway directly.</p>
              <RecheckButton reference={tx.reference} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
