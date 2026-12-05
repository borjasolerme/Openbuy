import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Openbuy demo',
  description: 'Demo store, /bank page and dashboard for Openbuy',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/">Dashboard</Link>
          <Link href="/store">Demo store</Link>
          <Link href="/bank">Bank (phone)</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
