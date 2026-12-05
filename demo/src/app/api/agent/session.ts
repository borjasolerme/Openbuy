import { accountFromRequest, type Account } from '@/lib/platform';

const isSessionId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{8,64}$/.test(value);

/**
 * Who is chatting: the account whose API key the page sends (it gets it after
 * login), and the chat session. The session key is the account's own, so one
 * account can't read or spend from another's chat, memory or wallet.
 */
export function agentSession(request: Request, sessionId: unknown): { account: Account; key: string } | 'no_account' | 'bad_session' {
  const account = accountFromRequest(request);
  if (!account) return 'no_account';
  if (!isSessionId(sessionId)) return 'bad_session';
  return { account, key: `${account.id}-${sessionId}` };
}
