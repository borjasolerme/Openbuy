import { connection, type NextRequest } from 'next/server';
import { listAttempts } from '@/lib/attempts.server';
import { loadAttempts } from '@/lib/globe-events';

// Latest attempts of one store, newest first: GET ?limit=100 (max 500).
//
// Demo caveat: auth is client-side (localStorage), so the server can't check
// that the caller owns the store. A real backend must authorize this.
export async function GET(request: NextRequest, { params }: { params: Promise<{ storeId: string }> }) {
  await connection(); // the log changes on every request: never prerender
  const { storeId } = await params;
  loadAttempts(storeId); // after a restart: refill from what the SDK reported
  const limit = Math.min(500, Math.max(1, Number(request.nextUrl.searchParams.get('limit')) || 100));
  return Response.json({ storeId, attempts: listAttempts(storeId, limit) }, { headers: { 'Cache-Control': 'no-store' } });
}
