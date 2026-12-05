import type { AgentIdentity, Buyer, CheckoutIntent, Mandate, PaymentCredential } from '../model.ts';
import { readAcpRequest } from './acp.ts';
import { MandateVerificationError, readAp2Mandates, type ReadMandatesOptions } from './ap2.ts';

type Obj = Record<string, unknown>;
const isObj = (value: unknown): value is Obj => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the protocol adapters found in one request, in the unified model. */
export interface ProtocolReading {
  protocol: CheckoutIntent['protocol'];
  sessionId?: string;
  idempotencyKey?: string;
  payment?: PaymentCredential;
  mandates: Mandate[];
  /** Who the agent says it is buying for. */
  buyer?: Buyer;
  /** Set when an object in the body is not bound to the request's HTTP signature. */
  bindingError?: string;
  /** Set when a mandate from a listed issuer does not verify: forged, tampered with, or out of date. */
  mandateError?: string;
}

/**
 * Visa Trusted Agent Protocol: besides the HTTP signature, the body can carry
 * an Agentic Consumer Recognition Object (`agenticConsumer`) and an Agentic
 * Payment Container (`agenticPaymentContainer`). Each repeats the `nonce` of
 * the HTTP signature and names its key (`kid`).
 *
 * This checks that binding: same nonce and same key as the verified
 * signature. It does not verify the objects' own signatures, because the
 * public spec doesn't define how to serialize them for signing.
 */
function readVisaTapObjects(body: Obj, agent: AgentIdentity, reading: ProtocolReading): void {
  for (const field of ['agenticConsumer', 'agenticPaymentContainer'] as const) {
    const object = body[field];
    if (!isObj(object)) continue;
    if (agent.status !== 'verified') {
      reading.bindingError = `${field} sent without a verified HTTP signature`;
    } else if (object.nonce !== agent.nonce) {
      reading.bindingError = `${field}.nonce does not match the HTTP signature`;
    } else if (object.kid !== undefined && object.kid !== agent.keyId) {
      reading.bindingError = `${field}.kid does not match the HTTP signature key`;
    } else if (field === 'agenticPaymentContainer') {
      reading.payment = { type: 'network_token', ...(agent.network ? { network: agent.network } : {}) };
    }
  }
}

/**
 * UCP carrying AP2 mandates: the checkout mandate is at `ap2.checkout_mandate`
 * and the payment mandate is the token of a payment instrument.
 */
async function readUcpAp2(body: Obj, reading: ProtocolReading, options: ReadMandatesOptions): Promise<void> {
  const tokens: string[] = [];
  if (isObj(body.ap2) && typeof body.ap2.checkout_mandate === 'string') tokens.push(body.ap2.checkout_mandate);

  const instruments = isObj(body.payment) && Array.isArray(body.payment.instruments) ? body.payment.instruments : [];
  for (const instrument of instruments) {
    const token = isObj(instrument) && isObj(instrument.credential) ? instrument.credential.token : undefined;
    if (typeof token === 'string' && token.includes('~')) {
      tokens.push(token);
      reading.payment = { type: 'ap2_payment_mandate', token };
    }
  }
  if (tokens.length === 0) return;

  reading.protocol = 'ucp';
  for (const token of tokens) {
    try {
      reading.mandates.push(...(await readAp2Mandates(token, options)));
    } catch (error) {
      // With issuers listed, a chain that fails its checks is a refusal with the reason.
      if (error instanceof MandateVerificationError && (options.issuers?.length ?? 0) > 0) {
        reading.mandateError = `The AP2 mandate does not verify: ${error.message}`;
      } else {
        reading.bindingError = 'AP2 mandate is not a readable SD-JWT';
      }
    }
  }
}

const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

/**
 * The agent's customer, from `buyer` in the body: ACP's shape
 * (`first_name`, `last_name`, `email`) or a plain `{ name, email }`.
 * Phone numbers and addresses are not kept.
 */
export function readBuyer(body: unknown): Buyer | undefined {
  const raw = isObj(body) ? body.buyer : undefined;
  if (!isObj(raw)) return undefined;
  const fullName = [text(raw.first_name, 100), text(raw.last_name, 100)].filter(Boolean).join(' ');
  const name = text(raw.name, 200) ?? (fullName || undefined);
  const email = text(raw.email, 320);
  if (!name && !email) return undefined;
  return { ...(name ? { name } : {}), ...(email ? { email } : {}) };
}

/** Run every protocol adapter over a request and merge what they find. */
export async function readProtocols(
  request: Request,
  body: unknown,
  agent: AgentIdentity,
  mandates: ReadMandatesOptions = {},
): Promise<ProtocolReading> {
  const reading: ProtocolReading = { protocol: 'direct', mandates: [] };

  const acp = readAcpRequest(request, body);
  if (acp) {
    reading.protocol = 'acp';
    if (acp.sessionId) reading.sessionId = acp.sessionId;
    if (acp.idempotencyKey) reading.idempotencyKey = acp.idempotencyKey;
    if (acp.payment) reading.payment = acp.payment;
  }

  const buyer = readBuyer(body);
  if (buyer) reading.buyer = buyer;

  if (isObj(body)) {
    readVisaTapObjects(body, agent, reading);
    await readUcpAp2(body, reading, mandates);
  }
  return reading;
}
