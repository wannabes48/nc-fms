'use client';
import { useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { Loader2, X } from 'lucide-react';
import { buttonClass, cx, type ButtonVariant } from './index';

/** Submit button that shows a spinner while its form's Server Action runs. */
export function SubmitButton({ children, pendingLabel, variant = 'primary', size = 'md', className, ...rest }:
  { children: React.ReactNode; pendingLabel?: string; variant?: ButtonVariant; size?: 'sm' | 'md' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || rest.disabled} aria-busy={pending} className={cx(buttonClass(variant, size), className)} {...rest}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending ? pendingLabel ?? children : children}
    </button>
  );
}

/** Accessible modal built on the native <dialog> element. */
export function Dialog({ open, onClose, title, description, children, wide }:
  { open: boolean; onClose: () => void; title: string; description?: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cx(
        'm-auto w-[calc(100%-2rem)] rounded-card border border-border bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/40',
        wide ? 'max-w-2xl' : 'max-w-lg',
      )}
    >
      {open && (
        <div>
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold">{title}</h2>
              {description && <p className="text-sm text-muted mt-0.5">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="rounded-btn p-1 text-muted hover:bg-surface-alt hover:text-ink" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="px-6 py-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}
