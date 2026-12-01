import type { Metadata } from 'next';
import { AuthShell } from '@/components/AuthShell';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Sign in' };

const REASONS: Record<string, string> = {
  'not-registered': 'That account is not registered as conference staff. Ask the conference admin to add you.',
  'no-access': 'Your account does not have a staff role. Ask the conference admin for access.',
  'link-expired': 'That link has expired or was already used. Request a new one.',
  'password-updated': 'Password updated. Sign in with your new password.',
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const { next, reason } = await searchParams;
  return (
    <AuthShell title="Sign in" subtitle="Use the email and password your conference admin set up for you.">
      <LoginForm next={next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'} notice={reason ? REASONS[reason] : undefined} success={reason === 'password-updated'} />
    </AuthShell>
  );
}
