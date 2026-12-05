import { definePolicy } from '@openbuy/merchant';
import { errorResponse } from '@/lib/platform';
import { viewPolicy } from '@/lib/policy-preview';

// Check a draft and return its code and effect, without saving it.
export async function POST(request: Request) {
  try {
    return Response.json(viewPolicy(definePolicy(await request.json())));
  } catch (error) {
    return errorResponse(400, 'invalid_policy', (error as Error).message);
  }
}
