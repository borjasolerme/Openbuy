import * as stylex from '@stylexjs/stylex';
import { PROTOCOLS } from '@openbuy/merchant';
import { Button, Container, Heading, Kicker, Lead, Stack, Text } from '@/components/ui';
import { SiteHeader } from '@/components/showcase/SiteHeader';
import { CodeBlock } from '@/components/demo/CodeBlock';
import { DEMO_ACCOUNT } from '@/lib/auth';
import { INSTALL_SNIPPET, SDK_REPO_URL } from '@/lib/sdk-snippets';
import { colors, space } from '@/styles/tokens.stylex';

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
          <Stack gap="xs" xstyle={styles.install}>
            <Text size="sm" weight="medium">
              For stores: one SDK, your rules, five agent protocols
            </Text>
            <CodeBlock label="Install command">{INSTALL_SNIPPET}</CodeBlock>
            <Text size="sm" tone="tertiary">
              Not on npm yet.{' '}
              <a href={SDK_REPO_URL} {...stylex.props(styles.link)}>
                Read the docs on GitHub
              </a>
              .
            </Text>
            <Text size="sm" tone="secondary">
              Works with{' '}
              {PROTOCOLS.map((protocol, index) => (
                <span key={protocol.id}>
                  {index > 0 ? ' · ' : ''}
                  <a href={protocol.links[0]?.url} target="_blank" rel="noreferrer" {...stylex.props(styles.link)}>
                    {protocol.name}
                  </a>
                </span>
              ))}
            </Text>
          </Stack>
        </Stack>
      </Container>
    </>
  );
}

const styles = stylex.create({
  install: {
    width: '100%',
    maxWidth: '520px',
    marginTop: space.lg,
  },
  link: {
    color: colors.text,
    textDecorationLine: 'underline',
    textUnderlineOffset: '3px',
  },
  // Grok hero: 128px from the top on desktop.
  hero: {
    paddingTop: { default: space.xxxl, '@media (min-width: 768px)': '128px' },
    paddingBottom: space.xxxl,
  },
});
