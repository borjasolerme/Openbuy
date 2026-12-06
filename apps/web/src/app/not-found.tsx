import type { Metadata } from 'next';
import * as stylex from '@stylexjs/stylex';
import { Button, Container, Heading, Lead, Stack } from '@/components/ui';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { space } from '@/styles/tokens.stylex';

export const metadata: Metadata = { title: 'Page not found' };

/**
 * App-wide 404. Defining it explicitly means Next.js never falls back to its
 * built-in `/_not-found` page, and unknown URLs get the same Grok layout as
 * the homepage.
 */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <Container as="main" xstyle={styles.hero}>
        <Stack gap="xl" align="start">
          <Heading level={1} size="display">
            Page not found
          </Heading>
          <Lead highlight="This page doesn't exist or has moved.">
            Check the address, or head back to the homepage.
          </Lead>
          <Stack direction="row" gap="xs" wrap>
            <Button href="/">Go home</Button>
            <Button href="/dashboard" variant="secondary">
              Open the dashboard
            </Button>
          </Stack>
        </Stack>
      </Container>
    </>
  );
}

const styles = stylex.create({
  // Same spacing as the homepage hero.
  hero: {
    paddingTop: { default: space.xxxl, '@media (min-width: 768px)': '128px' },
    paddingBottom: space.xxxl,
  },
});
