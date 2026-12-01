import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const REASONS = new Set(['not-registered', 'no-access', 'password-updated']);

async function signOut(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });
  const reason = request.nextUrl.searchParams.get('reason');
  const url = new URL('/login', request.nextUrl.origin);
  if (reason && REASONS.has(reason)) url.searchParams.set('reason', reason);
  return NextResponse.redirect(url, { status: 303 });
}

// POST from the sign-out button; GET when the API rejects a session.
export const POST = signOut;
export const GET = signOut;
