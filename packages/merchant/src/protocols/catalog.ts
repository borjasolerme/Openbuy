/**
 * The agent protocols the SDK understands: who publishes each one, what it is
 * for, where its documentation is, and how far the SDK supports it.
 */
export interface ProtocolInfo {
  id: 'web-bot-auth' | 'visa-tap' | 'mastercard-agent-pay' | 'acp' | 'ucp' | 'ap2';
  name: string;
  /** Who publishes it. */
  by: string;
  /** The question it answers for a store. */
  answers: string;
  /** One sentence on how it works. */
  summary: string;
  /** What the SDK does with it today, in one sentence. */
  support: string;
  /** The parts of the protocol the SDK follows. */
  follows: readonly string[];
  /** The parts it does not follow yet. */
  gaps: readonly string[];
  /** Whether the SDK checks its cryptography (`verified`; for AP2, mandates from the issuers you list) or only reads it (`read`). */
  level: 'verified' | 'read';
  links: readonly { label: string; url: string }[];
}

export const PROTOCOLS: readonly ProtocolInfo[] = [
  {
    id: 'web-bot-auth',
    name: 'Web Bot Auth',
    by: 'Cloudflare, proposed as an IETF standard',
    answers: 'Who is the agent?',
    summary:
      "The agent signs every request with its own key (RFC 9421). The store checks the signature against the public key the agent's company publishes.",
    support:
      'Signatures verified (Ed25519, ECDSA P-256 and P-384, RSA). Both Signature-Agent formats accepted. Key directories fetched and cached.',
    follows: [
      'RFC 9421 signature with tag "web-bot-auth", verified with Ed25519, ECDSA P-256 or P-384, or RSA (2048 bits or more)',
      'Required parameters: created, expires, keyid (JWK thumbprint), tag',
      'The signature must cover @authority or @target-uri, and signature-agent when that header is sent',
      'Signature-Agent as a string (Cloudflare) or a dictionary (later IETF drafts)',
      'Key directory at /.well-known/http-message-signatures-directory, over HTTPS, cached for an hour',
      'Nonce replay protection, and at most 24 hours of validity',
      'Content-Digest compared with the body when the signature covers it',
    ],
    gaps: ["The key directory response's own signature is not checked"],
    level: 'verified',
    links: [
      { label: 'Cloudflare docs', url: 'https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/' },
      { label: 'IETF draft: architecture', url: 'https://datatracker.ietf.org/doc/draft-meunier-web-bot-auth-architecture/' },
      { label: 'IETF draft: key directory', url: 'https://datatracker.ietf.org/doc/draft-meunier-http-message-signatures-directory/' },
      { label: 'RFC 9421: HTTP Message Signatures', url: 'https://www.rfc-editor.org/rfc/rfc9421.html' },
    ],
  },
  {
    id: 'visa-tap',
    name: 'Trusted Agent Protocol',
    by: 'Visa, with Cloudflare',
    answers: 'Who is the agent, which customer is it acting for, and is it browsing or paying?',
    summary:
      'Web Bot Auth with two tags, agent-browser-auth and agent-payer-auth, plus consumer and payment objects in the request body.',
    support:
      'Signatures verified. A browsing signature cannot pay. Body objects are checked for the same nonce and key; their own signatures are not verified yet.',
    follows: [
      'Tags agent-browser-auth (browsing) and agent-payer-auth (paying); a browsing signature cannot pay',
      'The signature must cover @authority and @path, with a nonce, and is valid for at most 8 minutes',
      'Nonce replay protection',
      'alg written as "ed25519" or "Ed25519"',
      'Body objects must repeat the nonce and key of the HTTP signature',
    ],
    gaps: [
      "The body objects' own signatures are not verified, and their field names are not confirmed against Visa's specification",
      "Visa's key directory URL is not published: configure directoryUrl or keys",
      'RSA keys signing with rsa-pss-sha256 (RSA-PSS is accepted as rsa-pss-sha512), and the non-standard keyId spelling of the sample agent',
    ],
    level: 'verified',
    links: [
      { label: 'Visa Developer: Trusted Agent Protocol', url: 'https://developer.visa.com/capabilities/trusted-agent-protocol' },
      { label: 'Reference implementation', url: 'https://github.com/visa/trusted-agent-protocol' },
      { label: 'Cloudflare: securing agentic commerce', url: 'https://blog.cloudflare.com/secure-agentic-commerce/' },
    ],
  },
  {
    id: 'mastercard-agent-pay',
    name: 'Agent Pay',
    by: 'Mastercard',
    answers: 'Who is the agent, and which card token does it pay with?',
    summary:
      'Agents registered with Mastercard sign requests with Web Bot Auth and pay with agentic tokens tied to the customer and their limits.',
    support:
      'Signatures verified with the agent-pay-auth tag. Agentic tokens need Mastercard onboarding: there is no public API.',
    follows: [
      'Web Bot Auth signatures from agents registered with Mastercard',
      'The agent-pay-auth tag, matched without regard to case (Mastercard writes it both ways)',
      'A nonce is required, with replay protection',
    ],
    gaps: [
      "The signature over the payment data and nonce that Mastercard describes for trusted-agent validation is not verified",
      "The required components and validity window are not published, so the Web Bot Auth ones are used",
      'Agentic tokens: registering an agent and getting tokens needs Mastercard onboarding',
    ],
    level: 'verified',
    links: [
      {
        label: 'Mastercard: agentic commerce guide',
        url: 'https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/',
      },
      {
        label: 'Mastercard: testing and reference',
        url: 'https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/24/',
      },
      {
        label: 'Mastercard: scaling agentic commerce with trust',
        url: 'https://www.mastercard.com/us/en/news-and-trends/stories/2025/scaling-agentic-commerce-with-trust.html',
      },
      { label: 'Cloudflare: securing agentic commerce', url: 'https://blog.cloudflare.com/secure-agentic-commerce/' },
    ],
  },
  {
    id: 'acp',
    name: 'Agentic Commerce Protocol (ACP)',
    by: 'OpenAI and Stripe',
    answers: 'How is the checkout done, and what does the agent pay with?',
    summary:
      'The agent creates, updates and completes a checkout session on the store, paying with a token such as a Stripe Shared Payment Token.',
    support:
      'Checkout requests and payment tokens read. API-Version and Idempotency-Key enforced. Allowance and token limits become mandates. No order webhooks yet.',
    follows: [
      'Checkout session paths: create, update, complete, cancel',
      'API-Version is required and must be one you support, else 400 with supported_versions',
      'Idempotency-Key is required on POST (400), scoped per endpoint, replayed for the same request, 422 for a different one',
      "ACP's flat error shape, with the Idempotency-Key echoed back",
      'The payment credential on complete, such as a Stripe Shared Payment Token',
      'The allowance of a delegated payment, as a mandate',
    ],
    gaps: [
      "ACP's own Signature and Timestamp headers are not verified",
      'The 409 answer while the first request with a key is still in flight',
      'Order webhooks, and building the checkout session responses (that is your checkout)',
    ],
    level: 'read',
    links: [
      { label: 'Specification', url: 'https://github.com/agentic-commerce-protocol/agentic-commerce-protocol' },
      { label: 'agenticcommerce.dev', url: 'https://www.agenticcommerce.dev/' },
      { label: 'Stripe: agentic commerce', url: 'https://docs.stripe.com/agentic-commerce' },
      {
        label: 'Stripe: Shared Payment Tokens',
        url: 'https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens',
      },
    ],
  },
  {
    id: 'ucp',
    name: 'Universal Commerce Protocol (UCP)',
    by: 'Google and partners',
    answers: 'How is the checkout done across platforms, and who is the agent?',
    summary:
      "The agent creates and completes checkout sessions on the store and signs each request (RFC 9421) with a key from the UCP profile it names in the UCP-Agent header.",
    support:
      "Request signatures verified with the key from the agent's UCP profile. Checkout paths read, and AP2 mandates in the body applied.",
    follows: [
      'A signed request with no tag and a UCP-Agent: profile="…" header is verified as UCP',
      "The profile must be a trusted agent's, and the key is found by keyid in its keys or in the profile document (fetched over HTTPS, cached for an hour)",
      'The signature must cover @method, @authority, @path and ucp-agent, plus @query, idempotency-key and content-digest when they apply',
      'Ed25519, ECDSA (ES256 is the baseline) or RSA keys, the algorithm taken from the key',
      'At most 24 hours old when created is set; replay protection through the Idempotency-Key',
      'Checkout session paths (/checkout-sessions) and AP2 mandates carried in the body',
    ],
    gaps: [
      "The profile document's own signature is not checked",
      'UCP signatures have no dedicated tests yet (the test agent can sign with ucp: true)',
      'Capability negotiation and building the checkout session responses (that is your checkout)',
    ],
    level: 'verified',
    links: [
      { label: 'UCP site', url: 'https://ucp.dev/' },
      { label: 'Request signatures', url: 'https://ucp.dev/specification/signatures/' },
      { label: 'AP2 mandates extension', url: 'https://ucp.dev/specification/payment/extensions/ap2-mandates/' },
    ],
  },
  {
    id: 'ap2',
    name: 'Agent Payments Protocol (AP2)',
    by: 'Google',
    answers: 'What did the person authorize?',
    summary:
      'Signed mandates (SD-JWT) say what the agent may buy and for how much, open for an agent acting alone or closed for one specific purchase.',
    support:
      'Checkout and Payment mandates read and applied as limits, also when carried by UCP. Chains from the issuers you list are verified.',
    follows: [
      'v0.2 mandate types: checkout and payment, each open or closed, as SD-JWT with selective disclosure',
      'Constraints applied: payment.amount_range, payment.budget, checkout.allowed_merchants, payment.allowed_payees',
      'The amount and payee of a closed payment mandate, and mandate expiry',
      'Mandates carried by UCP: ap2.checkout_mandate and payment instrument tokens',
      'Chain verification for listed issuers (mandateIssuers): issuer signature, delegated keys (cnf.jwk), sd_hash or issuer_jwt_hash binding, expiry. Tested against chains made by AP2\'s reference SDK',
    ],
    gaps: [
      'Chains signed with an X.509 certificate (x5c) are not verified, and neither are chains from issuers you do not list',
      'Other constraints are ignored: line items, execution date, recurrence, allowed instruments',
      "The merchant's own duties: signing the checkout, and returning checkout and mandate receipts",
    ],
    level: 'verified',
    links: [
      { label: 'AP2 site', url: 'https://ap2-protocol.org/' },
      { label: 'Specification', url: 'https://ap2-protocol.org/ap2/specification/' },
      { label: 'Source', url: 'https://github.com/google-agentic-commerce/AP2' },
      { label: 'UCP: AP2 mandates extension', url: 'https://ucp.dev/specification/payment/extensions/ap2-mandates/' },
    ],
  },
];
