import { connection, type NextRequest } from 'next/server';
import { STREAM_EVENT } from '@/lib/attempts';
import { subscribe } from '@/lib/attempts.server';
import { loadAttempts } from '@/lib/globe-events';

const HEARTBEAT_MS = 15_000;

// Server-Sent Events: one `attempt` event per new attempt of the store.
// Same demo caveat as the list route: the caller's ownership isn't checked.
export async function GET(request: NextRequest, { params }: { params: Promise<{ storeId: string }> }) {
  await connection();
  const { storeId } = await params;
  loadAttempts(storeId); // after a restart: refill from what the SDK reported
  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup(); // stream already closed
        }
      };
      const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      // Safari buffers the first 1 KB of a stream: pad so events show up at once.
      write(`: ${' '.repeat(2048)}\n\n`);
      send(STREAM_EVENT.ready, { storeId });

      const unsubscribe = subscribe(storeId, (attempt) => send(STREAM_EVENT.attempt, attempt));
      const heartbeat = setInterval(() => write(': ping\n\n'), HEARTBEAT_MS);
      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };
      request.signal.addEventListener('abort', () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
