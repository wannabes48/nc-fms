import { NextResponse, type NextRequest } from 'next/server';
import { API_URL, getAccessToken } from '@/lib/api';

/** Streams the CSV/Excel export from Django, adding the staff member's token on the server. */
export async function GET(request: NextRequest) {
  const token = await getAccessToken();
  if (!token) return NextResponse.redirect(new URL('/login', request.url));

  const upstream = await fetch(`${API_URL}/api/transactions/export/${request.nextUrl.search}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream || !upstream.ok || !upstream.body) {
    return new NextResponse('The export could not be produced. Go back and try again.', { status: upstream?.status ?? 502 });
  }
  const headers = new Headers();
  for (const h of ['content-type', 'content-disposition']) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new NextResponse(upstream.body, { headers });
}
