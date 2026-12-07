# Changelog

All notable changes to `@openbuy/merchant`. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package
follows [Semantic Versioning](https://semver.org/). Until 1.0.0, a minor
version may include breaking changes.

## Unreleased

## 0.1.2 - 2026-12-07

### Fixed

- `evaluate()` with an `amount` and no `stage` is now a checkout, whatever the
  path. Before, a handler mounted at a path without `checkout` in it (such as
  `/api/pay`) got the browse stage, so the limits and the bad-signature check
  were skipped and the request was allowed. Reported by Pico
  ([piiiico/awesome-agent-identity#10](https://github.com/piiiico/awesome-agent-identity/pull/10)).

### Changed

- `evaluate()` throws a `TypeError` for an `amount` with `stage: 'browse'` or
  `'cart'`, which never checked it.
- README: how the stage is decided.

## 0.1.1 - 2026-12-06

### Changed

- README: install from npm; the Known gaps section is removed.

## 0.1.0 - 2026-12-06

The first release on npm.

### Fixed

- `detectStage()` reads UCP's `/checkout-sessions/…` as a checkout. It was read as browsing, which skipped the rules.

### Added

- `createOpenbuy()` with `evaluate()`: rate limit, `Idempotency-Key` replay,
  identity, stage, rules and review, returning `allow`, `needs_approval` or `reject`.
- Review (check 5): an optional decision model for the checkouts the rules
  would send to the person. `review: { mode, reviewer, policy }` with modes
  `off`, `advise` and `decide`. The model answers yes/no questions with a
  probability each (`REVIEW_QUESTIONS`: `resale`, `burst`, and `policy` when
  the merchant wrote a note on what looks suspicious). `reviewVerdict()` counts
  the signs: none pays without asking, one asks the person, two refuse.
  `jevReviewer()` calls TypeSafe's Jev through OpenRouter's Decisions API or
  TypeSafe's own, and the signals are built by `reviewSignals()`. With an
  `account`, the mode and the note come from the dashboard's Settings and
  Openbuy's model answers. Replaces the advisory `risk` hook. New reject code
  `declined_by_review`.
- Confirmation for the person: `confirmationFor(receipt)` gives a short order
  reference (`orderReference`), the amount, how it was paid, who approved it
  and the receipt links, for the agent to relay after a payment. The receipt
  now carries the item (`description`), and reported decisions the merchant's name
  (`store`).
- Guidance for the agent: `guidanceFor(decision)` and
  `approvalGuidance(approval)` say what to tell the person, what to do next and
  whether a retry can work. `rejectResponse` and `approvalResponse` include it.
- `definePolicy()`, `DEFAULT_POLICY`, `money()` and the pure `decideCheckout()`:
  limits for verified and unknown agents, per-agent overrides and blocks, daily
  and monthly limits, accepted currencies, approval timeout and rate limit.
  Every guardrail can be removed (`null`, or `rateLimit: false`).
- `account` option: read the guardrails from an Openbuy account (cached,
  refreshed every minute, falling back to `policy` when Openbuy is unreachable)
  and report each decision and approval to its dashboard.
- `merchantName()`: the merchant name set in the Openbuy account (sent with the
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
- One RFC 9421 verifier for Web Bot Auth, Visa Trusted Agent Protocol and
  Mastercard Agent Pay, with per-tag signature profiles, both
  `Signature-Agent` formats and cached key directories. Keys may be Ed25519,
  ECDSA P-256 or P-384, or RSA (2048 bits or more). When a signature covers
  `content-digest`, the body must match it.
- UCP request signatures: a request with no `tag` that names its profile in
  `UCP-Agent` is verified with a key from that profile, for agents listed with
  `TrustedAgent.profile`.
- Mandates that only make limits stricter: AP2 v0.2 (`readAp2Mandates`), ACP
  allowances and Stripe Shared Payment Token limits; UCP bodies and Visa TAP
  body binding.
- AP2 mandate chain verification for the issuers in `mandateIssuers`: issuer
  signature, delegated keys, `sd_hash` or `issuer_jwt_hash` binding, and
  expiry, tested against chains made by AP2's reference SDK. A chain from a
  listed issuer that fails is refused with the new reject code
  `mandate_invalid`.
- Approvals: `requestApproval`, `resolveApproval`, `getApproval`,
  `listApprovals`, `approvalResponse`, with expiry after the policy's timeout.
- Signed receipts (`issueReceipt`, `verifyReceipt`, `generateReceiptKey`) and
  `disputeEvidence`.
- `explainDecision()` for a readable trace of a decision.
- `OpenbuyStore` and `createMemoryStore()`.
- `PROTOCOLS`: names, owners, documentation links, support level, and what the
  SDK follows and doesn't yet for each protocol.
- `@openbuy/merchant/testing`: `createTestAgent()`, which signs with any key
  type the SDK verifies (`key`) and the UCP way (`ucp: true`), and
  `directoryFetch()`.
