import * as stylex from '@stylexjs/stylex';
import { PROTOCOLS } from '@openbuy/merchant';
import { Badge, Button, Card, Code, Stack, Text } from '@/components/ui';
import { CodeBlock } from '@/components/demo/CodeBlock';
import { ConnectStore } from './ConnectStore';
import {
  APPROVAL_SNIPPET,
  CHECKOUT_SNIPPET,
  DEBUG_SNIPPET,
  INSTALL_SNIPPET,
  SDK_REPO_URL,
  TEST_SNIPPET,
} from '@/lib/sdk-snippets';
import { colors, fontSizes, radii, space } from '@/styles/tokens.stylex';

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <Card variant="solid">
      <Stack gap="md">
        <Text weight="medium">
          {number}. {title}
        </Text>
        {children}
      </Stack>
    </Card>
  );
}

/** The publisher alone ("Cloudflare, proposed as an IETF standard" → "Cloudflare"). */
const publisher = (by: string) => by.split(',')[0];

function Facts({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <Stack gap="xxs">
      <Text size="xs" weight="medium" tone="secondary">
        {title}
      </Text>
      <ul {...stylex.props(styles.facts)}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </Stack>
  );
}

/** How to add the SDK to a store, and the protocols it follows. */
export function SdkGuide() {
  return (
    <>
      <Text tone="secondary">
        <Code>@openbuy/merchant</Code> runs on your server. It checks every agent request and tells you to allow it,
        ask the person, or reject it.
      </Text>

      <Step number={1} title="Install">
        <CodeBlock label="Install command">{INSTALL_SNIPPET}</CodeBlock>
        <Text size="sm" tone="tertiary">
          Not published to npm yet. Until then it lives in the repo under <Code>packages/merchant</Code>.
        </Text>
      </Step>

      <Step number={2} title="Connect it to your account">
        <ConnectStore />
        <Text size="sm" tone="secondary">
          Your guardrails are the ones in the Guardrails tab, and your store’s decisions appear in Activity. If Openbuy can’t be reached, the store keeps applying the last guardrails it received.
        </Text>
      </Step>

      <Step number={3} title="Check each checkout">
        <CodeBlock label="Checkout handler">{CHECKOUT_SNIPPET}</CodeBlock>
      </Step>

      <Step number={4} title="Ask the person">
        <CodeBlock label="Approval flow">{APPROVAL_SNIPPET}</CodeBlock>
      </Step>

      <Step number={5} title="Debug and test">
        <CodeBlock label="Logging decisions">{DEBUG_SNIPPET}</CodeBlock>
        <CodeBlock label="Testing with a signing agent">{TEST_SNIPPET}</CodeBlock>
      </Step>

      <Card variant="solid">
        <Stack gap="xl">
          <Text weight="medium">Protocols</Text>
          {PROTOCOLS.map((protocol) => (
            <Stack key={protocol.id} gap="xs" xstyle={styles.protocol}>
              <Stack direction="row" justify="between" align="center" gap="md" wrap>
                <Text weight="medium">
                  {protocol.name}{' '}
                  <Text as="span" size="sm" tone="tertiary">
                    · {publisher(protocol.by)}
                  </Text>
                </Text>
                <Badge tone={protocol.level === 'verified' ? 'success' : 'neutral'}>
                  {protocol.level === 'verified' ? 'Signature verified' : 'Read and enforced'}
                </Badge>
              </Stack>
              <Text size="sm" tone="secondary">
                {protocol.answers}
              </Text>
              {/* The full support list stays one click away. */}
              <details {...stylex.props(styles.details)}>
                <summary {...stylex.props(styles.summary)}>Details</summary>
                <Stack gap="sm" xstyle={styles.detailsBody}>
                  <Facts title="Follows" items={protocol.follows} />
                  <Facts title="Not yet" items={protocol.gaps} />
                  <Text size="xs" tone="secondary">
                    {protocol.links.map((link, index) => (
                      <span key={link.url}>
                        {index > 0 ? ' · ' : ''}
                        <a href={link.url} target="_blank" rel="noreferrer" {...stylex.props(styles.link)}>
                          {link.label}
                        </a>
                      </span>
                    ))}
                  </Text>
                </Stack>
              </details>
            </Stack>
          ))}
        </Stack>
      </Card>

      <div>
        <Button href={SDK_REPO_URL} variant="secondary">
          Full documentation
        </Button>
      </div>
    </>
  );
}

const styles = stylex.create({
  link: {
    color: colors.text,
    textDecorationLine: 'underline',
    textUnderlineOffset: '3px',
  },
  protocol: {
    paddingTop: space.lg,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  details: {
    fontSize: fontSizes.sm,
  },
  summary: {
    width: 'fit-content',
    cursor: 'pointer',
    color: { default: colors.textSecondary, ':hover': colors.text },
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: colors.focusRing,
    borderRadius: radii.xs,
  },
  detailsBody: {
    paddingTop: space.sm,
  },
  facts: {
    margin: 0,
    paddingInlineStart: space.md,
    fontSize: '0.8125rem',
    lineHeight: 1.6,
    color: colors.textSecondary,
  },
});
