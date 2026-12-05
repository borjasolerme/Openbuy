import { handleCheckout } from '@/lib/checkout';

// Stage "checkout": POST { productId }. Answers 200, 202 (ask the person), 401, 403, 422 or 429.
export const POST = handleCheckout;
