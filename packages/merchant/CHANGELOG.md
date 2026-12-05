# Changelog

All notable changes to `@openbuy/merchant`. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package
follows [Semantic Versioning](https://semver.org/). Until 1.0.0, a minor
version may include breaking changes.

## Unreleased

Nothing has been published to npm yet. This is what the first release will contain.

### Added

- `createOpenbuy()` with `evaluate()`: rate limit, `Idempotency-Key` replay,
  identity, stage, rules and risk, returning `allow`, `needs_approval` or `reject`.
- `definePolicy()`, `DEFAULT_POLICY`, `money()` and the pure `decideCheckout()`:
  limits for verified and unknown agents, per-agent overrides and blocks, daily
  and monthly limits, accepted currencies, approval timeout and rate limit.
- One RFC 9421 verifier for Web Bot Auth, Visa Trusted Agent Protocol and
  Mastercard Agent Pay (Ed25519), with per-tag signature profiles, both
  `Signature-Agent` formats and cached key directories.
- Mandates that only make limits stricter: AP2 v0.2 (`readAp2Mandates`, read
  without signature verification), ACP allowances and Stripe Shared Payment
  Token limits; UCP bodies and Visa TAP body binding.
- Approvals: `requestApproval`, `resolveApproval`, `getApproval`,
  `listApprovals`, `approvalResponse`, with expiry after the policy's timeout.
- Signed receipts (`issueReceipt`, `verifyReceipt`, `generateReceiptKey`) and
  `disputeEvidence`.
- `explainDecision()` for a readable trace of a decision.
- `OpenbuyStore` and `createMemoryStore()`.
- `PROTOCOLS`: names, owners, documentation links and support level.
- `@openbuy/merchant/testing`: `createTestAgent()` and `directoryFetch()`.
