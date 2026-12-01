export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
// New projects issue a "publishable" key; older ones an "anon" key. Either works here.
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
