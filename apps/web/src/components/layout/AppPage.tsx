import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Container, Heading, Stack } from '@/components/ui';
import { space } from '@/styles/tokens.stylex';

/** Page title + content for the signed-in pages (the header is in the (app) layout). */
export function AppPage({
  title,
  size = 'md',
  children,
}: {
  title: string;
  /** Content width: md (880px) by default, lg (1200px) for wide pages like the dashboard. */
  size?: 'md' | 'lg';
  children: ReactNode;
}) {
  return (
    <Container as="main" size={size} xstyle={styles.main}>
      <Stack gap="xl">
        <Heading level={1} size="xl">
          {title}
        </Heading>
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
