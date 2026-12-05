import type { Metadata } from 'next';
import * as stylex from '@stylexjs/stylex';
import { AgentPlayground } from '@/components/agent/AgentPlayground';
import { AccountProvider } from '@/components/dashboard/AccountContext';
import { Container } from '@/components/ui';
import { space } from '@/styles/tokens.stylex';

export const metadata: Metadata = { title: 'Shopping agent' };

// The shopper's side of the demo, behind login like the dashboard: a real agent (Mastra) with a
// wallet, buying from stores that run the Openbuy SDK and get paid through the Open Bank Project
// sandbox or Stripe test mode. Its chat and wallet are the signed-in account's.
export default function AgentPage() {
  return (
    <Container as="main" size="lg" xstyle={styles.main}>
      <h1 {...stylex.props(styles.srOnly)}>Shopping agent</h1>
      <AccountProvider>
        <AgentPlayground />
      </AccountProvider>
    </Container>
  );
}

const styles = stylex.create({
  main: { paddingBlock: space.lg },
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
});
