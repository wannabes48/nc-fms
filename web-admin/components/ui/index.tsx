import Image from 'next/image';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { TxStatus } from '@/lib/types';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

// ---------- Buttons ----------

const BUTTON = {
  primary: 'bg-primary text-white hover:bg-primary-hover disabled:bg-primary/50',
  secondary: 'bg-surface text-ink border border-border hover:bg-surface-alt disabled:text-faint',
  danger: 'bg-danger text-white hover:bg-danger/90 disabled:bg-danger/50',
  ghost: 'text-muted hover:text-ink hover:bg-surface-alt',
};
export type ButtonVariant = keyof typeof BUTTON;

export const buttonClass = (variant: ButtonVariant = 'primary', size: 'sm' | 'md' = 'md') =>
  cx(
    'inline-flex items-center justify-center gap-2 rounded-btn font-medium transition-colors disabled:cursor-not-allowed whitespace-nowrap',
    size === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm',
    BUTTON[variant],
  );

export function ButtonLink({ href, variant = 'secondary', size = 'md', children, ...rest }:
  { href: string; variant?: ButtonVariant; size?: 'sm' | 'md'; children: React.ReactNode } & Omit<React.ComponentProps<typeof Link>, 'href'>) {
  return <Link href={href} className={buttonClass(variant, size)} {...rest}>{children}</Link>;
}

// ---------- Layout ----------

export function PageHeader({ title, description, actions }: { title: string; description?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: React.ReactNode }) {
  return <section className={cx('bg-surface border border-border rounded-card', className)}>{children}</section>;
}

export function CardHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {description && <p className="text-[13px] text-muted mt-0.5">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="h-11 w-11 rounded-full bg-primary-tint text-primary flex items-center justify-center mb-3">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="text-sm text-muted mt-1 max-w-sm">{children}</div>}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success' | 'warning'; children: React.ReactNode }) {
  const styles = {
    info: 'bg-accent-tint text-accent border-accent/20',
    error: 'bg-danger-tint text-danger border-danger/20',
    success: 'bg-primary-tint text-primary-deep border-primary-tint-border',
    warning: 'bg-warning-tint text-warning-ink border-warning/25',
  }[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-btn border px-4 py-3 text-sm', styles)}>{children}</div>;
}

// ---------- Forms ----------

export const inputClass =
  'h-10 w-full rounded-btn border border-border bg-surface px-3 text-sm text-ink placeholder:text-faint outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-surface-alt disabled:text-faint';

export function Field({ label, htmlFor, hint, error, children, className }:
  { label: string; htmlFor?: string; hint?: React.ReactNode; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-ink mb-1.5">{label}</label>
      {children}
      {error ? <p className="text-xs text-danger mt-1">{error}</p> : hint ? <p className="text-xs text-muted mt-1">{hint}</p> : null}
    </div>
  );
}

// ---------- Badges ----------

const STATUS: Record<TxStatus, { label: string; className: string; Icon: React.ElementType }> = {
  COMPLETED: { label: 'Completed', className: 'bg-primary-tint text-primary-deep', Icon: CheckCircle2 },
  PENDING: { label: 'Pending', className: 'bg-surface-alt text-muted', Icon: Clock },
  REVIEW: { label: 'Needs review', className: 'bg-warning-tint text-warning-ink', Icon: AlertTriangle },
  FAILED: { label: 'Failed', className: 'bg-danger-tint text-danger', Icon: XCircle },
};
export const STATUS_LABELS = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])) as Record<TxStatus, string>;

export function StatusBadge({ status }: { status: TxStatus }) {
  const s = STATUS[status] ?? STATUS.PENDING;
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', s.className)}>
      <s.Icon className="h-3.5 w-3.5" aria-hidden />
      {s.label}
    </span>
  );
}

export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'green' | 'blue' | 'amber' }) {
  const styles = {
    neutral: 'bg-surface-alt text-muted border-border',
    green: 'bg-primary-tint text-primary-deep border-primary-tint-border',
    blue: 'bg-accent-tint text-accent border-accent/20',
    amber: 'bg-warning-tint text-warning-ink border-warning/25',
  }[tone];
  return <span className={cx('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', styles)}>{children}</span>;
}

// ---------- Brand ----------

/** The church logo is black on transparent, so it always sits on a white tile. */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span className={cx('inline-flex items-center justify-center rounded-[10px] bg-white shrink-0', className)} style={{ width: size, height: size }}>
      <Image src="/logo.png" alt="Seventh-day Adventist Church" width={size} height={size} priority className="h-full w-full object-contain p-0.5" />
    </span>
  );
}
