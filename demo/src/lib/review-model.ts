import { jevReviewer, type Reviewer } from '@openbuy/merchant';

/**
 * The decision model Openbuy runs for its accounts (Settings → Decision model):
 * Jev, TypeSafe's System One model, which this check is designed for (typed
 * answers with calibrated probabilities).
 *
 * - With OPENROUTER_API_KEY: through OpenRouter's Decisions API.
 * - Else with TYPESAFE_API_KEY: through TypeSafe's own API.
 * - Else: none, and the SDK asks the person as if the review were off.
 *
 * OPENBUY_JEV_MODEL picks the version. Default: a pinned one, so answers do
 * not change when a new model ships.
 */
const MODEL = process.env.OPENBUY_JEV_MODEL || undefined;

export function reviewModel(): Reviewer | undefined {
  if (process.env.OPENROUTER_API_KEY) return jevReviewer({ apiKey: process.env.OPENROUTER_API_KEY, ...(MODEL ? { model: MODEL } : {}) });
  if (process.env.TYPESAFE_API_KEY) return jevReviewer({ apiKey: process.env.TYPESAFE_API_KEY, via: 'typesafe', ...(MODEL ? { model: MODEL } : {}) });
  return undefined;
}

/** For the Settings page: which model answers, in words. Null when none is set up. */
export function reviewModelName(): string | null {
  if (process.env.OPENROUTER_API_KEY) return `Jev (${MODEL ?? 'typesafe/jev-1.14'}), through OpenRouter`;
  if (process.env.TYPESAFE_API_KEY) return `Jev (${MODEL ?? 'jev-latest'}), through TypeSafe`;
  return null;
}
