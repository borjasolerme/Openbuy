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
  Every guardrail can be removed (`null`, or `rateLimit: false`).
- `account` option: read the guardrails from an Openbuy account (cached,
  refreshed every minute, falling back to `policy` when Openbuy is unreachable)
  and report each decision and approval to its dashboard.
- `merchantName()`: the store name set in the Openbuy account (sent with the
  guardrails as `store.name`), else `merchant`. Receipts use it.
- Buyer: `decision.buyer` from `evaluate`'s `buyer` option (your signed-in
  customer), else from the `buyer` the agent sends (ACP's `first_name`,
  `last_name`, `email`, or a plain `{ name, email }`); `readBuyer()` exported.
  Reports carry the buyer and the checks that ran.
- `evaluate` options `description` (what is bought) and `location` (where the
  request came from), reported to the dashboard.
- `openbuy.updatePolicy()` to change guardrails while running, `policyToCode()`
  to generate the code for a policy, and `policyToInput()` for its JSON form.
- ACP conformance in `evaluate()`: a supported `API-Version` and, on POST, an
  `Idempotency-Key` are required (400); keys are scoped per endpoint; ACP
  requests are rejected in ACP's error shape. Configure with `acpVersions`.
- Web Bot Auth conformance: a signature may cover `@target-uri` instead of
  `@authority`; `alg` may be written `Ed25519`; a `Signature` header without
  `Signature-Input` is not treated as an RFC 9421 signature.
- Mastercard Agent Pay's `agent-pay-auth` tag; tags are matched without regard to case.
- The risk hook runs with a deadline (`riskTimeoutMs`) and can no longer throw
  out of `evaluate()` or stall a checkout.
- `PROTOCOLS` lists, per protocol, what the SDK follows and what it doesn't.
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
