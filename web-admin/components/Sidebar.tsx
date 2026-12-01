'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, KeyRound, LayoutDashboard, LogOut, Menu, ReceiptText, Users, Wallet, X } from 'lucide-react';
import { AREA_ACCESS, ROLE_LABELS, type Area } from '@/lib/roles';
import type { Staff } from '@/lib/types';
import { cx, LogoMark } from './ui';

const NAV: { area: Area; label: string; href: string; icon: React.ElementType }[] = [
  { area: 'dashboard', label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { area: 'transactions', label: 'Transactions', href: '/transactions', icon: ReceiptText },
  { area: 'funds', label: 'Fund management', href: '/funds', icon: Wallet },
  { area: 'organization', label: 'Organization', href: '/organization', icon: Building2 },
  { area: 'staff', label: 'Staff & access', href: '/staff', icon: Users },
];

function NavContent({ staff, onNavigate }: { staff: Staff; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = NAV.filter((item) => AREA_ACCESS[item.area](staff.role));
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 h-16 border-b border-white/10">
        <LogoMark size={36} />
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight truncate">Nyamira Conference</p>
          <p className="text-xs text-on-deep-muted">Treasury</p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Main">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'flex items-center gap-3 rounded-btn px-3 py-2.5 text-sm font-medium transition-colors',
                active ? 'bg-white/15 text-white' : 'text-on-deep-muted hover:bg-white/10 hover:text-white',
              )}
            >
              <item.icon className="h-4 w-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="px-3 py-2">
          <p className="text-sm font-medium truncate">{staff.name}</p>
          <p className="text-xs text-on-deep-muted truncate">{ROLE_LABELS[staff.role]}</p>
        </div>
        <Link href="/account/password" onClick={onNavigate} className="flex items-center gap-3 rounded-btn px-3 py-2 text-sm text-on-deep-muted hover:bg-white/10 hover:text-white">
          <KeyRound className="h-4 w-4" aria-hidden /> Change password
        </Link>
        <form action="/auth/signout" method="post">
          <button type="submit" className="flex w-full items-center gap-3 rounded-btn px-3 py-2 text-sm text-on-deep-muted hover:bg-white/10 hover:text-white">
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export function Sidebar({ staff }: { staff: Staff }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 bg-primary-deep text-white h-screen sticky top-0">
        <NavContent staff={staff} />
      </aside>

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="lg:hidden fixed left-4 top-3.5 z-30 rounded-btn p-2 text-ink hover:bg-surface-alt"
        aria-label="Open menu"
      >
        <Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 bg-primary-deep text-white shadow-xl">
            <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-4 p-1 text-on-deep-muted hover:text-white" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            <NavContent staff={staff} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
