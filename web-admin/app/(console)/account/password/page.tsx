'use client';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { buttonClass, Card, Field, inputClass, Notice, PageHeader } from '@/components/ui';

export default function ChangePasswordPage() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get('password'));
    if (password !== String(form.get('confirm'))) {
      setError('The two passwords do not match.');
      return;
    }
    setPending(true);
    setError('');
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setError(error.message);
      setPending(false);
      return;
    }
    // Sign out everywhere else is handled by Supabase; send them back through sign-in.
    window.location.assign('/auth/signout?reason=password-updated');
  }

  return (
    <>
      <PageHeader title="Change password" description="Choose a password only you know. You'll sign in again afterwards." />
      <Card className="max-w-md p-6">
        <form onSubmit={onSubmit} className="space-y-5">
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="New password" htmlFor="password" hint="At least 8 characters.">
            <input id="password" name="password" type="password" minLength={8} required autoComplete="new-password" className={inputClass} />
          </Field>
          <Field label="Confirm new password" htmlFor="confirm">
            <input id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" className={inputClass} />
          </Field>
          <button type="submit" disabled={pending} className={buttonClass('primary')}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            Update password
          </button>
        </form>
      </Card>
    </>
  );
}
