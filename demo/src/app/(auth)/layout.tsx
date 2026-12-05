import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { colors, fontSizes, fontWeights, radii, space, tracking } from '@/styles/tokens.stylex';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div {...stylex.props(styles.page)}>
      <Link href="/" {...stylex.props(styles.brand)}>
        <span aria-hidden {...stylex.props(styles.mark)} />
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
  mark: {
    width: '14px',
    height: '14px',
    borderRadius: radii.full,
    backgroundColor: colors.textStrong,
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
