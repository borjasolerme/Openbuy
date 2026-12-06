import { connection, type NextRequest } from 'next/server';
import { attemptsFromEvents } from '@/lib/activity';
import { STREAM_EVENT } from '@/lib/attempts';
import { accountFromSession, eventsAfter, eventsOfAttempts, signedOut } from '@/lib/platform';

const POLL_MS = 1_500;
const HEARTBEAT_MS = 15_000;
// Close before the function's time limit. The browser reconnects with the last
// event id it got (`Last-Event-ID`), so nothing is missed.
const MAX_OPEN_MS = 240_000;

// Server-Sent Events: one `attempt` event per new or updated attempt of the
// signed-in user's stores. Events can reach any server instance, so this reads
// the database for new ones every 1.5 s instead of listening in memory.
export async function GET(request: NextRequest) {
  await connection();
  const account = await accountFromSession(request);
  if (!account) return signedOut();
  // Where to start: the id the browser got last (on reconnect), or the snapshot's.
  let lastId = Number(request.headers.get('last-event-id') ?? request.nextUrl.searchParams.get('after')) || 0;

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const write = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      const close = () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      // Safari buffers the first 1 KB of a stream: pad so events show up at once.
      write(`: ${' '.repeat(2048)}\n\n`);
      write(`event: ${STREAM_EVENT.ready}\ndata: {}\n\n`);

      let polling = false;
      const poll = async () => {
        if (polling || closed) return;
        polling = true;
        try {
          const fresh = await eventsAfter(account.id, lastId);
          if (fresh.length > 0) {
            lastId = fresh.at(-1)!.id;
            // Rebuild each touched attempt from all of its events, so an answer arrives with its decision.
            const touched = [...new Set(fresh.map(({ event }) => event.attemptId))];
            for (const attempt of attemptsFromEvents(account, await eventsOfAttempts(account.id, touched)).reverse()) {
              write(`id: ${lastId}\nevent: ${STREAM_EVENT.attempt}\ndata: ${JSON.stringify(attempt)}\n\n`);
            }
          }
        } catch {
          // The database did not answer: try again at the next tick.
        } finally {
          polling = false;
        }
      };

      const timer = setInterval(() => void poll(), POLL_MS);
      const heartbeat = setInterval(() => write(': ping\n\n'), HEARTBEAT_MS);
      const limit = setTimeout(close, MAX_OPEN_MS);
      cleanup = () => {
        closed = true;
        clearInterval(timer);
        clearInterval(heartbeat);
        clearTimeout(limit);
      };
      request.signal.addEventListener('abort', close);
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
