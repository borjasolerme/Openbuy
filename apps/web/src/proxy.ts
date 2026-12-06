import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/lib/auth';

// The dashboard is for signed-in users; login and signup are for everyone else.
// The API routes check the session themselves.
export async function proxy(request: NextRequest) {
  const session = await auth.api.getSession({ headers: request.headers });
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/dashboard') && !session) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname + search)}`, request.url));
  }
  if ((pathname === '/login' || pathname === '/signup' || pathname === '/two-factor') && session) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  return NextResponse.next();
}

export const config = { matcher: ['/dashboard/:path*', '/login', '/signup', '/two-factor'] };
