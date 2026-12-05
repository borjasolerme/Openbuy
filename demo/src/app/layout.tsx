import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import * as stylex from '@stylexjs/stylex';
import { colors, fonts, fontSizes, lineHeights } from '@/styles/tokens.stylex';
import './stylex.css';

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Openbuy', template: '%s · Openbuy' },
  description: 'Openbuy design system',
};

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  colorScheme: 'dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body {...stylex.props(styles.body)}>{children}</body>
    </html>
  );
}

const styles = stylex.create({
  body: {
    minHeight: '100dvh',
    backgroundColor: colors.bg,
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: fontSizes.md,
    lineHeight: lineHeights.normal,
    colorScheme: 'dark',
  },
});
