// Usage: npm run agent -- "Buy the headphones"
// Needs ANTHROPIC_API_KEY (or another provider's key with OPENBUY_AGENT_MODEL).
import { shoppingAgent } from './agent.ts';

const prompt = process.argv.slice(2).join(' ') || 'Buy the noise-cancelling headphones.';
const result = await shoppingAgent.generate(prompt);
console.log(result.text);
