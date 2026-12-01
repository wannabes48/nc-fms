import { LogoMark } from './ui';

/** Split-screen frame shared by the sign-in and password pages. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen flex">
      <div className="hidden lg:flex w-[44%] max-w-xl bg-primary-deep text-white flex-col justify-between p-12 relative overflow-hidden">
        <div aria-hidden className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-primary/50" />
        <div aria-hidden className="absolute -left-16 bottom-10 h-56 w-56 rounded-full bg-primary/30" />
        <div className="relative flex items-center gap-3">
          <LogoMark size={52} />
          <div>
            <p className="font-semibold leading-tight">Nyamira Conference</p>
            <p className="text-sm text-on-deep-muted">Seventh-day Adventist Church</p>
          </div>
        </div>
        <div className="relative">
          <h1 className="text-4xl font-bold tracking-tight leading-tight">Conference Treasury</h1>
          <p className="mt-3 text-on-deep-muted max-w-sm">
            Tithes, offerings and campaign giving from every church, reconciled in one place.
          </p>
        </div>
        <p className="relative text-xs text-on-deep-muted">For authorised conference, district and church staff.</p>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <LogoMark size={44} className="border border-border" />
            <div>
              <p className="font-semibold leading-tight">Nyamira Conference</p>
              <p className="text-sm text-muted">Treasury</p>
            </div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
          <p className="text-sm text-muted mt-1 mb-8">{subtitle}</p>
          {children}
        </div>
      </div>
    </main>
  );
}
