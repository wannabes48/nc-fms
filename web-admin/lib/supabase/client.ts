'use client';
import { createBrowserClient } from '@supabase/ssr';
import { supabaseKey, supabaseUrl } from './env';

/** Supabase client for Client Components (sign in, password reset, sign out). */
export function createClient() {
  return createBrowserClient(supabaseUrl, supabaseKey);
}
