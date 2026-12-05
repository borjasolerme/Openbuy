import type { ReactNode } from 'react';
import Link from 'next/link';
import * as stylex from '@stylexjs/stylex';
import { PROTOCOLS } from '@openbuy/merchant';
import { Button, Container, Heading, Lead, Stack, Text } from '@/components/ui';
import { SiteHeader } from '@/components/showcase/SiteHeader';
import { GitHubStar } from '@/components/home/GitHubStar';
import { InstallCommand } from '@/components/home/InstallCommand';
import { ApprovalPreview, DecisionPreview, LimitsPreview, ReceiptPreview } from '@/components/home/Previews';
import { GITHUB_URL } from '@/lib/github';
import { INSTALL_SNIPPET, SDK_REPO_URL } from '@/lib/sdk-snippets';
import { colors, fontSizes, fontWeights, media, radii, space, tracking } from '@/styles/tokens.stylex';

export default function HomePage() {
  return (
    <>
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
              Let AI agents pay within your limits
            </Heading>
            <Lead highlight="Your agent shops, the store checks it," xstyle={styles.heroLead}>
              and your bank asks you before anything big.
            </Lead>
            <Stack direction="row" gap="xs" wrap justify="center">
              <Button href="/signup">Sign up</Button>
              <Button href="/login" variant="secondary">
                Try the demo
              </Button>
            </Stack>
            <InstallCommand command={INSTALL_SNIPPET} />
          </Stack>
          <div {...stylex.props(styles.heroVisual)}>
            <DecisionPreview />
          </div>
        </Container>

        <Container as="section" aria-label="Protocols" xstyle={styles.protocols}>
          <Text size="sm" tone="tertiary">
            Works with
          </Text>
          <ul {...stylex.props(styles.protocolList)}>
            {PROTOCOLS.map((protocol) => (
              <li key={protocol.id}>
                <a href={protocol.links[0]?.url} target="_blank" rel="noreferrer" {...stylex.props(styles.protocol)}>
                  {protocol.name.replace(/ \(.+\)$/, '')}
                </a>
              </li>
            ))}
          </ul>
        </Container>

        <Feature title="Your limits, on every request" visual={<LimitsPreview />}>
          The SDK runs on your store’s server and checks each agent request against the limits you set in the
          dashboard. Changes apply within a minute, with no deploy.
        </Feature>

        <Feature title="The person says yes or no" visual={<ApprovalPreview />} flip>
          Above your limit, the person’s bank asks them. If they say No, or don’t answer within 10 minutes, the agent
          gets 402. Openbuy never sees their phone or their code.
        </Feature>

        <Feature title="Proof of every purchase" visual={<ReceiptPreview />}>
          Each payment gets a signed receipt: the agent, the rules that applied, who gave the OK and the price charged.
          If a dispute arrives, it’s your evidence.
        </Feature>

        <Container as="section" size="md" xstyle={styles.cta}>
          <Stack gap="lg" align="center">
            <Heading level={2} size="xl">
              Add Openbuy to your store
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
    paddingTop: { default: space.xxxl, [media.md]: '128px' },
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
    marginTop: { default: space.xxl, [media.md]: space.xxxl },
  },
  protocols: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: space.sm,
    paddingBlock: space.xxl,
    textAlign: 'center',
  },
  protocolList: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: space.lg,
    rowGap: space.xs,
    listStyle: 'none',
  },
  protocol: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.medium,
    letterSpacing: tracking.tight,
    color: { default: colors.textSecondary, ':hover': colors.textStrong },
    textDecoration: 'none',
    borderRadius: radii.xs,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: colors.focusRing,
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
