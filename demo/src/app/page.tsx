import * as stylex from '@stylexjs/stylex';
import { Button, Container, Heading, Kicker, Lead, Stack, Text } from '@/components/ui';
import { SiteHeader } from '@/components/showcase/SiteHeader';
import { DEMO_ACCOUNT } from '@/lib/auth';
import { space } from '@/styles/tokens.stylex';

// Homepage: one hero, nothing else.
export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <Container as="main" xstyle={styles.hero}>
        <Stack gap="xl" align="start">
          <Kicker label="Openbuy">Payments for AI agents</Kicker>
          <Heading level={1} size="display">
            Let AI agents pay.
            <br />
            Within your limits.
          </Heading>
          <Lead highlight="Your agent shops, the store checks it,">
            and your bank asks you before anything big.
          </Lead>
          <Stack direction="row" gap="xs" wrap>
            <Button href="/signup">Sign up</Button>
            <Button href="/login" variant="secondary">
              Try the demo
            </Button>
          </Stack>
          <Text size="sm" tone="secondary">
            Demo account: {DEMO_ACCOUNT.email} · {DEMO_ACCOUNT.password}
          </Text>
        </Stack>
      </Container>
    </>
  );
}

const styles = stylex.create({
  // Grok hero: 128px from the top on desktop.
  hero: {
    paddingTop: { default: space.xxxl, '@media (min-width: 768px)': '128px' },
    paddingBottom: space.xxxl,
  },
});
