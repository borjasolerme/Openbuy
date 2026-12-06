import type { ReactNode } from 'react';
import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { PROTOCOLS } from '@openbuy/merchant';
import { Button, Container, Heading, Lead, Stack, Text } from '@/components/ui';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { GitHubStar } from '@/components/home/GitHubStar';
import { InstallCommand } from '@/components/home/InstallCommand';
import { HeroStage } from '@/components/home/HeroStage';
import { IdentityPreview, LimitsPreview, ReceiptPreview } from '@/components/home/Previews';
import { GITHUB_URL } from '@/lib/github';
import { SITE } from '@/lib/site';
import { INSTALL_SNIPPET, SDK_REPO_URL } from '@/lib/sdk-snippets';
import { colors, fontSizes, media, space } from '@/styles/tokens.stylex';

const protocolNames = PROTOCOLS.slice(0, 3).map((protocol) => protocol.name);

/** What Google and other crawlers read about the product (schema.org). */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: SITE.name, url: SITE.url, description: SITE.description },
    {
      '@type': 'SoftwareApplication',
      name: SITE.name,
      url: SITE.url,
      description: SITE.description,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Node.js 22 or later',
      license: 'https://opensource.org/licenses/MIT',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
    {
      '@type': 'SoftwareSourceCode',
      name: '@openbuy/merchant',
      codeRepository: SITE.repo,
      programmingLanguage: 'TypeScript',
      license: 'https://opensource.org/licenses/MIT',
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        // Escaped as the Next.js JSON-LD guide recommends.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, '\\u003c') }}
      />
      <SiteHeader
        actions={
          <>
            <span {...stylex.props(styles.headerStar)}>
              <GitHubStar label="GitHub" variant="ghost" size="sm" />
            </span>
            <Button href="/login" variant="ghost" size="sm">
              Log in
            </Button>
            <Button href="/signup" variant="secondary">
              Sign up
            </Button>
          </>
        }
      />

      <main>
        <Container as="section" xstyle={styles.hero}>
          <Stack gap="lg" align="center">
            <Heading level={1} size="display" xstyle={styles.heroTitle}>
              Accept payments from AI agents
            </Heading>
            <Lead highlight="Know who is buying, let verified agents pay," xstyle={styles.heroLead}>
              and keep a signed receipt for every purchase. For stores, SaaS and any site that takes payments online.
            </Lead>
            <Stack direction="row" gap="xs" wrap justify="center">
              <Button href="/signup">Add it to your checkout</Button>
              <GitHubStar />
            </Stack>
            <InstallCommand command={INSTALL_SNIPPET} />
          </Stack>
          <div {...stylex.props(styles.heroVisual)}>
            <HeroStage />
          </div>
        </Container>

        <Feature title="Know who is buying" visual={<IdentityPreview protocols={protocolNames} />}>
          The SDK runs on your server and checks each request: a verified agent’s signature, an agent with no
          signature, or a fake one. Each gets its own rules, and every attempt is in your dashboard.
        </Feature>

        <Feature title="Say yes to agent sales" visual={<LimitsPreview />} flip>
          Verified agents pay at once up to the amount you choose. Bigger purchases wait for the buyer’s OK from their
          bank, and too many attempts get 429. Change the rules in the dashboard, with no deploy.
        </Feature>

        <Feature title="An audit trail for every payment" visual={<ReceiptPreview />}>
          Each payment gets a signed receipt: the agent, the rules that applied, who approved and the price charged.
          When a dispute arrives, the evidence is ready.
        </Feature>

        <Container as="section" size="md" xstyle={styles.cta}>
          <Stack gap="lg" align="center">
            <Heading level={2} size="xl">
              Add Openbuy to your checkout
            </Heading>
            <Stack direction="row" gap="xs" wrap justify="center">
              <Button href="/signup">Sign up</Button>
              <GitHubStar />
            </Stack>
          </Stack>
        </Container>
      </main>

      <footer {...stylex.props(styles.footer)}>
        <Container xstyle={styles.footerInner}>
          <Text size="sm" tone="tertiary">
            Openbuy is open source.
          </Text>
          <nav aria-label="Footer" {...stylex.props(styles.footerNav)}>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer" {...stylex.props(styles.footerLink)}>
              GitHub ↗
            </a>
            <a href={SDK_REPO_URL} target="_blank" rel="noreferrer" {...stylex.props(styles.footerLink)}>
              SDK docs ↗
            </a>
            <Link href="/login" {...stylex.props(styles.footerLink)}>
              Log in
            </Link>
          </nav>
        </Container>
      </footer>
    </>
  );
}

/** Text on one side, a picture of the product on the other. */
function Feature({ title, visual, flip = false, children }: { title: string; visual: ReactNode; flip?: boolean; children: ReactNode }) {
  return (
    <Container as="section" xstyle={styles.feature}>
      <Stack gap="md" xstyle={[styles.featureText, flip && styles.flipText]}>
        <Heading level={2} size="xl">
          {title}
        </Heading>
        <Text size="md" tone="secondary" xstyle={styles.featureBody}>
          {children}
        </Text>
      </Stack>
      <div {...stylex.props(styles.featureVisual, flip && styles.flipVisual)}>{visual}</div>
    </Container>
  );
}

const styles = stylex.create({
  // The star count needs room: phones keep it in the footer and the closing section.
  headerStar: {
    display: { default: 'none', [media.sm]: 'inline-flex' },
  },
  hero: {
    paddingTop: { default: space.xxl, [media.md]: space.huge },
    paddingBottom: space.xxl,
    textAlign: 'center',
  },
  heroTitle: {
    maxWidth: '14ch',
  },
  heroLead: {
    maxWidth: '36ch',
  },
  heroVisual: {
    display: 'flex',
    justifyContent: 'center',
    marginTop: { default: space.xl, [media.md]: space.xxl },
  },
  feature: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.lg]: '1fr 1fr' },
    alignItems: 'center',
    columnGap: space.xxxl,
    rowGap: space.xl,
    paddingBlock: { default: space.xxl, [media.lg]: space.xxxl },
  },
  featureText: {
    maxWidth: '440px',
  },
  featureBody: {
    lineHeight: 1.6,
  },
  featureVisual: {
    display: 'flex',
    justifyContent: { default: 'flex-start', [media.lg]: 'flex-end' },
  },
  // Flipped: picture first on wide screens, text still first on phones.
  flipText: {
    order: { default: 0, [media.lg]: 2 },
    justifySelf: { default: 'start', [media.lg]: 'end' },
  },
  flipVisual: {
    order: { default: 0, [media.lg]: 1 },
    justifyContent: 'flex-start',
  },
  cta: {
    paddingBlock: space.section,
    textAlign: 'center',
  },
  footer: {
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  footerInner: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingBlock: space.lg,
  },
  footerNav: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: space.lg,
  },
  footerLink: {
    fontSize: fontSizes.sm,
    color: { default: colors.textSecondary, ':hover': colors.textStrong },
    textDecoration: 'none',
  },
});
