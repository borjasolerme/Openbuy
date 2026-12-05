import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { LogoMark } from '@/components/ui';
import { colors, fontSizes, fontWeights, space, tracking } from '@/styles/tokens.stylex';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div {...stylex.props(styles.page)}>
      <Link href="/" {...stylex.props(styles.brand)}>
        <LogoMark size={16} />
        Openbuy
      </Link>
      <div {...stylex.props(styles.toggle)}>
        <ThemeToggle />
      </div>
      <main {...stylex.props(styles.main)}>{children}</main>
    </div>
  );
}

const styles = stylex.create({
  page: {
    position: 'relative',
    minHeight: '100dvh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: space.xl,
    paddingInline: space.md,
    paddingBlock: space.xl,
    backgroundColor: colors.bg,
  },
  brand: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    letterSpacing: tracking.tight,
    color: colors.text,
    textDecoration: 'none',
  },
  toggle: {
    position: 'absolute',
    top: space.md,
    right: space.md,
  },
  main: {
    position: 'relative',
    flexGrow: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
});
