import { jwkThumbprint } from './keys.ts';

/** Well-known path of an agent's key directory (HTTP Message Signatures Directory draft). */
export const DIRECTORY_PATH = '/.well-known/http-message-signatures-directory';

export interface KeyDirectoryOptions {
  /** Cache each directory for this long. Default 1 hour. */
  cacheMs?: number;
  /** Allow `http://` directories. Only for local development. Default false. */
  allowInsecure?: boolean;
  fetch?: typeof fetch;
  now?: () => number;
}

interface CachedDirectory {
  expiresAt: number;
  keys: Map<string, JsonWebKey>;
}

/**
 * Fetches and caches agents' public keys: from a Web Bot Auth key directory,
 * or from a UCP profile. Both are JSON documents with a `keys` JWK Set.
 *
 * Not verified yet: the directory response's own signature. The directory is
 * trusted because it is fetched over HTTPS from an origin the store listed.
 */
export class KeyDirectory {
  readonly #cacheMs: number;
  readonly #allowInsecure: boolean;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #cache = new Map<string, CachedDirectory>();

  constructor(options: KeyDirectoryOptions = {}) {
    this.#cacheMs = options.cacheMs ?? 60 * 60 * 1000;
    this.#allowInsecure = options.allowInsecure ?? false;
    this.#fetch = options.fetch ?? fetch;
    this.#now = options.now ?? Date.now;
  }

  /** Look up `keyId` in the directory at `url`. Resolves to `undefined` when it isn't there. */
  async findKey(url: string, keyId: string, abortSignal?: AbortSignal): Promise<JsonWebKey | undefined> {
    const cached = this.#cache.get(url);
    if (cached && cached.expiresAt > this.#now()) return cached.keys.get(keyId);

    const keys = await this.#load(url, abortSignal);
    this.#cache.set(url, { expiresAt: this.#now() + this.#cacheMs, keys });
    return keys.get(keyId);
  }

  async #load(url: string, abortSignal?: AbortSignal): Promise<Map<string, JsonWebKey>> {
    const { protocol } = new URL(url);
    if (protocol !== 'https:' && !(protocol === 'http:' && this.#allowInsecure)) {
      throw new Error(`Key directory must be https: ${url}`);
    }
    const response = await this.#fetch(url, {
      headers: { accept: 'application/http-message-signatures-directory+json, application/json' },
      redirect: 'error',
      signal: abortSignal ?? null,
    });
    if (!response.ok) throw new Error(`Key directory ${url} answered ${response.status}`);

    // `keys` is the JWK Set of a key directory or a UCP profile. Earlier UCP profiles called it `signing_keys`.
    const body = (await response.json()) as { keys?: unknown; signing_keys?: unknown };
    const listed = Array.isArray(body.keys) ? body.keys : Array.isArray(body.signing_keys) ? body.signing_keys : [];
    const keys = new Map<string, JsonWebKey>();
    for (const jwk of listed as JsonWebKey[]) {
      try {
        keys.set(await jwkThumbprint(jwk), jwk);
        // Registries that hand out their own key ids list them as `kid`.
        const kid = (jwk as { kid?: unknown }).kid;
        if (typeof kid === 'string') keys.set(kid, jwk);
      } catch {
        // A key type the SDK does not verify: skip it.
      }
    }
    return keys;
  }
}
