import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Container, Eyebrow, Heading, Stack } from '@/components/ui';
import { space } from '@/styles/tokens.stylex';

/** Page title + content for the signed-in demo pages (the header is in the (app) layout). */
export function DemoPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <Container as="main" size="md" xstyle={styles.main}>
      <Stack gap="xl">
        <Stack gap="xs">
          <Eyebrow>{eyebrow}</Eyebrow>
          <Heading level={1} size="xl">
            {title}
          </Heading>
        </Stack>
        {children}
      </Stack>
    </Container>
  );
}

const styles = stylex.create({
  main: {
    paddingBlock: space.xxl,
  },
});
