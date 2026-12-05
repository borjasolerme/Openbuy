import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Button, Container, Eyebrow, Heading, Stack } from '@/components/ui';
import { SiteHeader, type NavItem } from '@/components/showcase/SiteHeader';
import { media, space } from '@/styles/tokens.stylex';

export const DEMO_NAV: NavItem[] = [
  { href: '/', label: 'Dashboard' },
  { href: '/store', label: 'Demo store' },
  { href: '/bank', label: 'Bank' },
  { href: '/design-system', label: 'Design system' },
];

/** Shell for the Openbuy demo pages: header, page title and content. */
export function DemoPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <>
      <SiteHeader nav={DEMO_NAV} />
      {/* The header hides its nav below 1024px, so small screens get it here. */}
      <Stack as="nav" aria-label="Demo" direction="row" gap="xxs" wrap xstyle={styles.mobileNav}>
        {DEMO_NAV.map((item) => (
          <Button key={item.href} href={item.href} variant="ghost" size="sm">
            {item.label}
          </Button>
        ))}
      </Stack>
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
    </>
  );
}

const styles = stylex.create({
  mobileNav: {
    display: { default: 'flex', [media.lg]: 'none' },
    paddingInline: space.gutter,
    paddingTop: space.sm,
  },
  main: {
    paddingBlock: space.xxl,
  },
});
