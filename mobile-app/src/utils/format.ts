import i18n from '../i18n';

const locale = () => (i18n.language === 'sw' ? 'sw-KE' : 'en-KE');

export function toNumber(value: string | number | null | undefined): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Number.isFinite(n) ? n : 0;
}

/** 4500 -> "4,500" (no decimals unless asked) */
export function formatAmount(value: string | number, decimals = 0): string {
  return toNumber(value).toLocaleString('en-KE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

/** 4500 -> "KES 4,500" */
export function formatKES(value: string | number, decimals = 0): string {
  return `KES ${formatAmount(value, decimals)}`;
}

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(locale(), opts);
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}, ${d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

/** "Sat 28 Nov · 10:14" */
export function formatShortDayTime(iso: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${day} · ${time}`;
}

export function monthKey(iso: string) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(iso: string) {
  return new Date(iso).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });
}

export function initials(first?: string, last?: string) {
  return `${(first || '').trim().charAt(0)}${(last || '').trim().charAt(0)}`.toUpperCase() || '?';
}
