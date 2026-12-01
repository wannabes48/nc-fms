'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { buttonClass, Field, inputClass, Notice } from '@/components/ui';

export function LoginForm({ next, notice, success }: { next: string; notice?: string; success?: boolean }) {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError('');
    const form = new FormData(e.currentTarget);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    });
    if (error) {
      setError(error.message === 'Invalid login credentials' ? "That email or password isn't right." : error.message);
      setPending(false);
      return;
    }
    // Full navigation so the server sees the new session cookie.
    window.location.assign(next);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {notice && <Notice tone={success ? 'success' : 'warning'}>{notice}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="Email address" htmlFor="email">
        <input id="email" name="email" type="email" autoComplete="email" required autoFocus className={inputClass} />
      </Field>
      <Field label="Password" htmlFor="password">
        <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </Field>
      <button type="submit" disabled={pending} className={`${buttonClass('primary')} w-full h-11`}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
      <p className="text-center text-sm">
        <Link href="/forgot-password" className="text-accent hover:underline">Forgot your password?</Link>
      </p>
    </form>
  );
}
