import type { Metadata } from 'next';
import * as stylex from '@stylexjs/stylex';
import { PROTOCOLS } from '@openbuy/merchant';
import { Badge, Button, Card, Code, Stack, Text } from '@/components/ui';
import { CodeBlock } from '@/components/demo/CodeBlock';
import { DemoPage } from '@/components/demo/DemoPage';
import {
  APPROVAL_SNIPPET,
  CHECKOUT_SNIPPET,
  DEBUG_SNIPPET,
  INSTALL_SNIPPET,
  POLICY_SNIPPET,
  SDK_REPO_URL,
  TEST_SNIPPET,
} from '@/lib/sdk-snippets';
import { colors } from '@/styles/tokens.stylex';

export const metadata: Metadata = { title: 'SDK' };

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

// SDK quickstart, inside the platform.
export default function SdkPage() {
  return (
    <DemoPage eyebrow="SDK" title="Add Openbuy to your store">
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

      <Step number={2} title="Set your rules">
        <CodeBlock label="Policy and client setup">{POLICY_SNIPPET}</CodeBlock>
        <Text size="sm" tone="secondary">
          Everything is optional. The defaults: up to €300 pays at once, €300–500 asks the person, above €500 is
          blocked, €1,000 per month. See this store’s rules on the Rules page.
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
        <Stack gap="lg">
          <Text weight="medium">Protocols</Text>
          {PROTOCOLS.map((protocol) => (
            <Stack key={protocol.id} gap="xs">
              <Stack direction="row" justify="between" align="center" gap="md" wrap>
                <Text size="sm" weight="medium">
                  {protocol.name}{' '}
                  <Text as="span" size="sm" tone="tertiary">
                    · {protocol.by}
                  </Text>
                </Text>
                <Badge tone={protocol.level === 'verified' ? 'success' : 'neutral'}>
                  {protocol.level === 'verified' ? 'Signature verified' : 'Read'}
                </Badge>
              </Stack>
              <Text size="sm" tone="secondary">
                {protocol.summary}
              </Text>
              <Text size="xs" tone="tertiary">
                In the SDK: {protocol.support}
              </Text>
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
          ))}
        </Stack>
      </Card>

      <Stack direction="row" gap="xs">
        <Button href={SDK_REPO_URL} variant="secondary">
          Full documentation
        </Button>
      </Stack>
    </DemoPage>
  );
}

const styles = stylex.create({
  link: {
    color: colors.text,
    textDecorationLine: 'underline',
    textUnderlineOffset: '3px',
  },
});
