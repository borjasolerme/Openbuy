import { DEFAULT_RULES } from '@openbuy/merchant';

// Stage "checkout". TODO: run openbuy.evaluate(request) (checks 1–5), create the
// payment order (OBP or Stripe), and answer 200 + receipt id, 401, 402, 403 or 429.
export async function POST() {
  return Response.json({ error: 'Not implemented yet', rules: DEFAULT_RULES }, { status: 501 });
}
