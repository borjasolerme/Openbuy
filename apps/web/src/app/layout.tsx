import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import * as stylex from '@stylexjs/stylex';
import { themeScript } from '@/components/theme/themeClasses';
import { SITE } from '@/lib/site';
import { colors, fonts, fontSizes, lineHeights } from '@/styles/tokens.stylex';
import './stylex.css';

const geistSans = Geist({ subsets: ['latin'], variable: '--font-geist-sans', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    'AI agents',
    'agentic commerce',
    'agent payments',
    'Web Bot Auth',
    'Visa Trusted Agent Protocol',
    'Mastercard Agent Pay',
    'ACP',
    'AP2',
    'UCP',
    'SDK',
  ],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    siteName: SITE.name,
    url: '/',
    title: SITE.title,
    description: SITE.description,
    locale: 'en_US',
  },
  twitter: { card: 'summary_large_image', title: SITE.title, description: SITE.description },
  robots: { index: true, follow: true },
  category: 'technology',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f8f6' },
    { media: '(prefers-color-scheme: dark)', color: '#131211' },
  ],
  colorScheme: 'light dark',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script may add a theme class before React hydrates.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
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
  },
});
