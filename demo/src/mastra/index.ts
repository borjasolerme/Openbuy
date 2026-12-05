import { Mastra } from '@mastra/core/mastra';
import { shoppingAgent } from './agents/shopping-agent';

/** The Mastra instance: the shopping agent on /agent. */
export const mastra = new Mastra({ agents: { shoppingAgent } });
