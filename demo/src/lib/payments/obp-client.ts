/**
 * A tiny client for the Open Bank Project API (https://apiexplorer-ii-sandbox.openbankproject.com).
 *
 * Authentication is Direct Login: username + password + consumer key give a
 * token, sent as `DirectLogin: token=…` on every call. OBP calls it "for
 * hackathons, testing and trusted environments", which is what the demo is;
 * a real integration uses OAuth2 / OIDC.
 *
 * No imports on purpose: the setup script (scripts/obp-setup.ts) runs this
 * file directly with Node, outside Next.js.
 */

export interface ObpConfig {
  host: string;
  consumerKey: string;
  username: string;
  password: string;
}

export class ObpError extends Error {
  // A plain field, not a constructor parameter property: Node's type stripping can't run those.
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ObpError';
    this.status = status;
  }
}

/** The OBP settings from the environment, or a message saying which ones are missing. */
export function obpConfigFromEnv(env: Record<string, string | undefined> = process.env): ObpConfig | string {
  const missing = ['OBP_CONSUMER_KEY', 'OBP_USERNAME', 'OBP_PASSWORD'].filter((name) => !env[name]);
  if (missing.length > 0) return `Open Bank Project is not set up: add ${missing.join(', ')} to demo/.env.local`;
  return {
    host: (env.OBP_API_HOST || 'https://apisandbox.openbankproject.com').replace(/\/+$/, ''),
    consumerKey: env.OBP_CONSUMER_KEY!,
    username: env.OBP_USERNAME!,
    password: env.OBP_PASSWORD!,
  };
}

export interface ObpClient {
  /** Call `/obp/{path}`, e.g. `v7.0.0/users/current`. Logs in on the first call, and again if the token expired. */
  call<T = unknown>(method: string, path: string, body?: unknown): Promise<T>;
}

export function createObpClient(config: ObpConfig): ObpClient {
  let token: Promise<string> | undefined;

  async function login(): Promise<string> {
    // Values are quoted so a password with a comma survives.
    const header = `username="${config.username}", password="${config.password}", consumer_key="${config.consumerKey}"`;
    const response = await fetch(`${config.host}/obp/v6.0.0/my/logins/direct`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', DirectLogin: header },
    });
    const body = (await response.json().catch(() => ({}))) as { token?: string; message?: string };
    if (!response.ok || !body.token) {
      throw new ObpError(response.status, `OBP login failed (${response.status}): ${body.message ?? 'no token'}`);
    }
    return body.token;
  }

  async function send(method: string, path: string, body: unknown, current: string) {
    return fetch(`${config.host}/obp/${path}`, {
      method,
      headers: { 'content-type': 'application/json', DirectLogin: `token=${current}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }

  return {
    async call<T>(method: string, path: string, body?: unknown): Promise<T> {
      token ??= login();
      token.catch(() => (token = undefined));
      let response = await send(method, path, body, await token);
      if (response.status === 401) {
        token = login();
        response = await send(method, path, body, await token);
      }
      const json = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new ObpError(response.status, `OBP ${method} ${path} → ${response.status}: ${json.message ?? ''}`);
      return json as T;
    },
  };
}

/** Euros as OBP wants them: a string with two decimals. */
export const obpAmount = (cents: number) => (cents / 100).toFixed(2);

export interface ObpTransactionRequest {
  id: string;
  status: string;
  transaction_ids?: string[] | string;
  /** v4.0.0+ */
  challenges?: { id: string }[] | null;
  /** v2.1.0 */
  challenge?: { id: string } | null;
}

/**
 * Move money between two accounts of the same OBP bank with a SANDBOX_TAN
 * transaction request. Above the bank's threshold OBP asks for a challenge;
 * in the sandbox the answer is always 123.
 */
export async function sandboxTransfer(
  client: ObpClient,
  transfer: { bankId: string; fromAccountId: string; toAccountId: string; cents: number; description: string },
): Promise<ObpTransactionRequest> {
  const base = `v4.0.0/banks/${transfer.bankId}/accounts/${transfer.fromAccountId}/owner/transaction-request-types/SANDBOX_TAN/transaction-requests`;
  let request = await client.call<ObpTransactionRequest>('POST', base, {
    to: { bank_id: transfer.bankId, account_id: transfer.toAccountId },
    value: { currency: 'EUR', amount: obpAmount(transfer.cents) },
    description: transfer.description,
  });
  const challenges = request.challenges ?? (request.challenge ? [request.challenge] : []);
  if (request.status === 'INITIATED') {
    for (const challenge of challenges) {
      request = await client.call<ObpTransactionRequest>('POST', `${base}/${request.id}/challenge`, {
        id: challenge.id,
        answer: '123',
      });
    }
  }
  return request;
}
