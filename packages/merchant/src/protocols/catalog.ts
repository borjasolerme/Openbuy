/**
 * The agent protocols the SDK understands: who publishes each one, what it is
 * for, where its documentation is, and how far the SDK supports it.
 */
export interface ProtocolInfo {
  id: 'web-bot-auth' | 'visa-tap' | 'mastercard-agent-pay' | 'acp' | 'ap2';
  name: string;
  /** Who publishes it. */
  by: string;
  /** The question it answers for a store. */
  answers: string;
  /** One sentence on how it works. */
  summary: string;
  /** What the SDK does with it today. */
  support: string;
  /** Whether the SDK checks its cryptography (`verified`) or only reads it (`read`). */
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
    support: 'Signatures verified (Ed25519). Both Signature-Agent formats accepted. Key directories fetched and cached.',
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
      'Signatures verified, with the tags Cloudflare documents for both card networks. Agentic tokens need Mastercard onboarding: there is no public API.',
    level: 'verified',
    links: [
      {
        label: 'Mastercard: agentic commerce guide',
        url: 'https://developer.mastercard.com/merchant-cloud/documentation/tutorials-and-guides/agentic-commerce-guide/21/',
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
      'Checkout requests and payment tokens read. Idempotency-Key replays return the first decision. Allowance and token limits become mandates. No order webhooks yet.',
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
    id: 'ap2',
    name: 'Agent Payments Protocol (AP2)',
    by: 'Google',
    answers: 'What did the person authorize?',
    summary:
      'Signed mandates (SD-JWT) say what the agent may buy and for how much, open for an agent acting alone or closed for one specific purchase.',
    support:
      'Checkout and Payment mandates read and applied as limits, also when carried by UCP. Mandate signatures are not verified yet.',
    level: 'read',
    links: [
      { label: 'AP2 site', url: 'https://ap2-protocol.org/' },
      { label: 'Specification', url: 'https://ap2-protocol.org/ap2/specification/' },
      { label: 'Source', url: 'https://github.com/google-agentic-commerce/AP2' },
      { label: 'UCP: AP2 mandates extension', url: 'https://ucp.dev/specification/payment/extensions/ap2-mandates/' },
    ],
  },
];
