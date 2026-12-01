'use client';
import { useActionState } from 'react';
import { RefreshCw } from 'lucide-react';
import { recheckTransaction, resolveTransaction } from '../actions';
import { Field, inputClass, Notice } from '@/components/ui';
import { SubmitButton } from '@/components/ui/client';

export function RecheckButton({ reference }: { reference: string }) {
  const [state, action] = useActionState(recheckTransaction.bind(null, reference), null);
  return (
    <form action={action} className="space-y-3">
      <SubmitButton variant="secondary" pendingLabel="Checking…"><RefreshCw className="h-4 w-4" aria-hidden />Check with gateway</SubmitButton>
      {state && <Notice tone={state.ok ? 'success' : 'error'}>{state.message}</Notice>}
    </form>
  );
}

export function ResolveForm({ reference }: { reference: string }) {
  const [state, action] = useActionState(resolveTransaction.bind(null, reference), null);
  return (
    <form action={action} className="space-y-4">
      {state && !state.ok && <Notice tone="error">{state.message}</Notice>}
      <fieldset>
        <legend className="block text-[13px] font-medium text-ink mb-2">Decision</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <label className="flex items-start gap-2 rounded-btn border border-border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-tint">
            <input type="radio" name="status" value="COMPLETED" required className="mt-0.5 accent-primary" />
            <span><strong className="block">Accept as received</strong><span className="text-muted">Count it in reports at the recorded split.</span></span>
          </label>
          <label className="flex items-start gap-2 rounded-btn border border-border p-3 text-sm has-[:checked]:border-danger has-[:checked]:bg-danger-tint">
            <input type="radio" name="status" value="FAILED" required className="mt-0.5 accent-danger" />
            <span><strong className="block">Mark as failed</strong><span className="text-muted">Exclude it; refund outside the system.</span></span>
          </label>
        </div>
      </fieldset>
      <Field label="Note" htmlFor="note" hint="Saved to the audit log with your name.">
        <textarea id="note" name="note" required rows={3} className={`${inputClass} h-auto py-2`} placeholder="e.g. Member confirmed by phone; bank statement matches." />
      </Field>
      <SubmitButton pendingLabel="Saving…">Resolve payment</SubmitButton>
    </form>
  );
}
