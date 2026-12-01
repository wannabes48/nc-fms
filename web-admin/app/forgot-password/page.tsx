'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { AuthShell } from '@/components/AuthShell';
import { buttonClass, Field, inputClass, Notice } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [state, setState] = useState<'idle' | 'pending' | 'sent'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setState('pending');
    setError('');
    const email = String(new FormData(e.currentTarget).get('email')).trim();
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/account/password`,
    });
    if (error) {
      setError(error.message);
      setState('idle');
      return;
    }
    setState('sent');
  }

  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link to choose a new password.">
      {state === 'sent' ? (
        <Notice tone="success">If that address belongs to a staff account, a reset link is on its way. Open it in this browser.</Notice>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="Email address" htmlFor="email">
            <input id="email" name="email" type="email" autoComplete="email" required autoFocus className={inputClass} />
          </Field>
          <button type="submit" disabled={state === 'pending'} className={`${buttonClass('primary')} w-full h-11`}>
            {state === 'pending' && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Send reset link
          </button>
        </form>
      )}
      <Link href="/login" className="mt-8 inline-flex items-center gap-1.5 text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>
    </AuthShell>
  );
}
