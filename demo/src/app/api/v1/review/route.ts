import type { ReviewSignals } from '@openbuy/merchant';
import { accountFromRequest, errorResponse, unauthorized } from '@/lib/platform';
import { reviewModel } from '@/lib/review-model';

const MAX_BYTES = 16_000;

// Asked by the SDK when an account's Settings switch the review on: POST { signals }
// (the facts of one unclear checkout, no personal data) → { model, probabilities }.
// Openbuy holds the model key, so the store needs none. The SDK turns the
// probabilities into the decision with its own fixed thresholds, and asks the
// person when this route is slow or fails.
export async function POST(request: Request) {
  if (!accountFromRequest(request)) return unauthorized();
  const text = await request.text();
  if (text.length > MAX_BYTES) return errorResponse(413, 'too_large', 'The signals are too large');
  let signals: ReviewSignals | undefined;
  try {
    signals = (JSON.parse(text) as { signals?: ReviewSignals }).signals;
  } catch {
    // handled below
  }
  if (typeof signals !== 'object' || signals === null) return errorResponse(400, 'bad_request', 'Send { signals }');

  const reviewer = reviewModel();
  if (!reviewer) return errorResponse(503, 'review_not_configured', 'No decision model is set up. Add TYPESAFE_API_KEY or OPENROUTER_API_KEY.');
  try {
    return Response.json(await reviewer(signals, { abortSignal: request.signal }));
  } catch (error) {
    return errorResponse(502, 'review_failed', error instanceof Error ? error.message : 'The decision model failed');
  }
}
