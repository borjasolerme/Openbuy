import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { Button } from '@/components/ui';
import { blurs, colors, fontSizes, fontWeights, gradients, media, radii, space, tracking } from '@/styles/tokens.stylex';

export type NavItem = { href: string; label: string };

const SHOWCASE_NAV: NavItem[] = [
  { href: '/design-system#color', label: 'Color' },
  { href: '/design-system#light', label: 'Mesh' },
  { href: '/design-system#type', label: 'Type' },
  { href: '/design-system#components', label: 'Components' },
];

/** Grok header: 56px + hairline, translucent canvas over a 12px blur, centered nav. */
export function SiteHeader({ nav = SHOWCASE_NAV }: { nav?: NavItem[] }) {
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
        <Button href="/login" variant="ghost" size="sm">
          Log in
        </Button>
        <Button href="/signup" variant="secondary">
          Sign up
        </Button>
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
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: colors.borderSubtle,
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
    backgroundImage: gradients.meshEmber,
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
