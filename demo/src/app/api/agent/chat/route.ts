import { handleChatStream } from '@mastra/ai-sdk';
import { toAISdkMessages } from '@mastra/ai-sdk/ui';
import { RequestContext } from '@mastra/core/request-context';
import { createUIMessageStreamResponse } from 'ai';
import { mastra } from '@/mastra';
import type { ShoppingContext } from '@/mastra/tools/shopping';
import { locationOfRequest } from '@/lib/geo';
import { errorResponse, unauthorized } from '@/lib/platform';
import { agentSession } from '../session';

const AGENT_ID = 'shoppingAgent';

// The chat on /agent, as in Mastra's Next.js guide: POST streams the agent's answer in AI SDK
// format; GET returns the conversation from the agent's memory. The session id (made by the page)
// is the memory thread and the wallet. Needs the signed-in account's API key: every message spends
// OpenRouter credit.
export async function POST(request: Request) {
  if (!process.env.OPENROUTER_API_KEY) {
    return errorResponse(503, 'agent_not_configured', 'Add OPENROUTER_API_KEY to demo/.env.local and restart the dev server.');
  }
  const { sessionId, ...params } = (await request.json()) as { sessionId?: unknown; messages?: unknown[] };
  const session = agentSession(request, sessionId);
  if (session === 'no_account') return unauthorized();
  if (session === 'bad_session') return errorResponse(400, 'bad_session', 'Send a sessionId');

  const requestContext = new RequestContext<ShoppingContext>();
  requestContext.set('origin', new URL(request.url).origin);
  requestContext.set('sessionId', session.key);
  // Where the person is: the stores report it with each decision, and the dashboard's globe draws it.
  const location = await locationOfRequest(request);
  if (location) requestContext.set('location', location);

  const stream = await handleChatStream({
    mastra,
    agentId: AGENT_ID,
    version: 'v7',
    params: {
      ...params,
      // The memory has the history: send only the new message.
      messages: (params.messages ?? []).slice(-1),
      maxSteps: 12,
      requestContext,
      memory: { thread: session.key, resource: session.account.id },
    } as Parameters<typeof handleChatStream>[0]['params'],
  });
  return createUIMessageStreamResponse({ stream });
}

export async function GET(request: Request) {
  const session = agentSession(request, new URL(request.url).searchParams.get('session'));
  if (session === 'no_account') return unauthorized();
  if (session === 'bad_session') return Response.json([]);
  const memory = await mastra.getAgentById('shopping-agent').getMemory();
  const recalled = await memory?.recall({ threadId: session.key, resourceId: session.account.id }).catch(() => null);
  return Response.json(toAISdkMessages(recalled?.messages ?? [], { version: 'v7' }));
}
