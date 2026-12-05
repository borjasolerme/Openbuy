import type { ReactNode } from 'react';
import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { Button } from '@/components/ui';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { blurs, colors, fontSizes, fontWeights, media, radii, space, tracking } from '@/styles/tokens.stylex';

export type NavItem = { href: string; label: string };

/** Grok header: 56px + hairline, translucent canvas over a 12px blur, centered nav. */
export function SiteHeader({ nav = [], actions }: { nav?: NavItem[]; actions?: ReactNode }) {
  return (
    <header {...stylex.props(styles.header)}>
      <Link href="/" {...stylex.props(styles.brand)}>
        <span aria-hidden {...stylex.props(styles.mark)} />
        Openbuy
      </Link>
      <nav aria-label="Main" {...stylex.props(styles.nav)}>
        {nav.map((item) => (
          <Button key={item.href} href={item.href} variant="ghost" size="sm">
            {item.label}
          </Button>
        ))}
      </nav>
      <div {...stylex.props(styles.actions)}>
        <ThemeToggle />
        {actions ?? (
          <>
            <Button href="/login" variant="ghost" size="sm">
              Log in
            </Button>
            <Button href="/signup" variant="secondary">
              Sign up
            </Button>
          </>
        )}
      </div>
    </header>
  );
}

const styles = stylex.create({
  header: {
    position: 'sticky',
    top: 0,
    zIndex: 50,
    display: 'grid',
    gridTemplateColumns: { default: '1fr auto', [media.lg]: '1fr auto 1fr' },
    alignItems: 'center',
    gap: space.md,
    height: '57px',
    paddingInline: { default: space.md, [media.sm]: space.lg },
    backgroundColor: colors.chrome,
    backdropFilter: blurs.chrome,
  },
  brand: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    justifySelf: 'start',
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    letterSpacing: tracking.tight,
    color: colors.textStrong,
    textDecoration: 'none',
  },
  mark: {
    width: '16px',
    height: '16px',
    borderRadius: radii.full,
    backgroundColor: colors.textStrong,
  },
  nav: {
    display: { default: 'none', [media.lg]: 'flex' },
    alignItems: 'center',
  },
  actions: {
    display: 'flex',
    alignItems: 'center',
    justifySelf: 'end',
    gap: space.xxs,
  },
});
