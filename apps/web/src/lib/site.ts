/** What the site says about itself to search engines and link previews. One place, so they can't drift. */
export const SITE = {
  name: 'Openbuy',
  url: 'https://www.openbuy.dev',
  title: 'Openbuy: decide which AI agents can pay you',
  /** Under 160 characters, so Google shows it whole. */
  description:
    'Open-source SDK that decides whether an AI agent can pay you: verify the agent, apply your limits, ask the buyer, sign a receipt. For stores and SaaS.',
  repo: 'https://github.com/borjasolerme/Openbuy',
} as const;
