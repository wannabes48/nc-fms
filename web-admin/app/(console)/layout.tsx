import { MapPin } from 'lucide-react';
import { getStaff } from '@/lib/api';
import { isConferenceLevel, ROLE_LABELS } from '@/lib/roles';
import { Sidebar } from '@/components/Sidebar';

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  const scopeHint = isConferenceLevel(staff.role)
    ? 'All stations, districts and churches'
    : staff.role === 'DISTRICT_PASTOR'
      ? 'Churches in your district only'
      : 'Your church only';

  return (
    <div className="flex min-h-screen">
      <Sidebar staff={staff} />
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-surface/90 backdrop-blur border-b border-border flex items-center justify-between gap-4 pl-16 pr-4 lg:px-8">
          <div className="flex items-center gap-2 min-w-0" title={scopeHint}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary-tint-border bg-primary-tint px-3 py-1 text-xs font-semibold text-primary-deep min-w-0">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">Viewing: {staff.scope_name}</span>
            </span>
            <span className="hidden md:inline text-xs text-muted">{scopeHint}</span>
          </div>
          <span className="hidden sm:inline text-xs text-muted">{ROLE_LABELS[staff.role]}</span>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 max-w-[1400px] w-full">{children}</main>
      </div>
    </div>
  );
}
