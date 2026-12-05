import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Code,
  Container,
  Eyebrow,
  Field,
  GradientPanel,
  Heading,
  Kicker,
  Lead,
  MESH_PALETTES,
  Orb,
  Stack,
  Tag,
  Text,
} from '@/components/ui';
import type { CardVariant, HeadingSize, MeshPalette, OrbSize } from '@/components/ui';
import { AppWindowDemo } from '@/components/showcase/AppWindowDemo';
import { Group, Section } from '@/components/showcase/Section';
import { GlowTile, GradientTile, MeshTile, Specimen, Swatch, TileGrid } from '@/components/showcase/Tiles';
import { colors, gradients, hues, media, radii, space } from '@/styles/tokens.stylex';

/* Token listings: names are shown, values come straight from the tokens. */

const COLOR_GROUPS = [
  { title: 'Canvas & surfaces', tokens: ['bg', 'bgSubtle', 'surface', 'surfaceRaised', 'surfaceGlass', 'chrome'] },
  { title: 'App window', tokens: ['windowFrame', 'windowSidebar', 'windowMain', 'windowRed', 'windowYellow', 'windowGreen'] },
  { title: 'Fills & borders', tokens: ['fill', 'fillHover', 'fillActive', 'borderSubtle', 'border', 'borderStrong', 'borderControl', 'borderFocus'] },
  { title: 'Text', tokens: ['textStrong', 'text', 'textBody', 'textNav', 'textSecondary', 'textTertiary', 'textDisabled'] },
  { title: 'Chat', tokens: ['bubbleUser', 'bubbleAgent'] },
  { title: 'Accent & status', tokens: ['accent', 'success', 'warning', 'danger'] },
] as const;

const HUES = ['lavender', 'pink', 'lilac', 'peach', 'periwinkle', 'ember', 'apricot', 'rust', 'navy', 'crimson', 'orchid', 'fern', 'sage', 'pine', 'pearl'] as const;
const UTILITY_GRADIENTS = ['iridescent', 'scrim', 'spotlight', 'sheen'] as const;
const ORB_SIZES: OrbSize[] = ['xs', 'sm', 'md', 'lg', 'xl'];

const PANELS: { palette: MeshPalette; title: string; body: string }[] = [
  { palette: 'ember', title: 'Checkout in one tap', body: 'Grainy mesh, eased scrim, content at the bottom.' },
  { palette: 'dusk', title: 'Price alerts', body: 'Deep palettes keep white text legible.' },
  { palette: 'moss', title: 'Group buying', body: 'One panel per feature, never as page background.' },
];

const TYPE_SCALE: { size: HeadingSize; detail: string }[] = [
  { size: 'display', detail: '44–68px · 525 · 1.02' },
  { size: 'xxl', detail: '36–52px · 525 · 1.05' },
  { size: 'xl', detail: '28–34px · 525 · 1.15' },
  { size: 'lg', detail: '24px · 500 · 1.15' },
  { size: 'md', detail: '20px · 500' },
  { size: 'sm', detail: '18px · 500' },
];

const RADII = ['xs', 'sm', 'md', 'lg', 'xl', 'xxl', 'xxxl', 'full'] as const;
const SPACING = ['xxs', 'xs', 'sm', 'md', 'lg', 'xl', 'xxl', 'xxxl', 'huge'] as const;

const WATCHLIST = [
  { name: 'Studio headphones', tag: '−18% · below target', done: true },
  { name: 'Standing desk', tag: 'Restock in 3 days', done: true },
  { name: 'Espresso grinder', tag: 'Watching 4 stores', done: false },
];

// Internal reference for developers: only served by `npm run dev`. In a production build it is a 404.
export const metadata: Metadata = { title: 'Design system', robots: { index: false, follow: false } };

export default function DesignSystemPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <>
      <main>
        {/* Hero: Grok layout on a flat canvas (headline on the left, lead on the right) */}
        <section {...stylex.props(styles.hero)}>
          <Container xstyle={styles.heroInner}>
            <div {...stylex.props(styles.heroGrid)}>
              <div {...stylex.props(styles.heroMain)}>
                <Heading level={1} size="display" xstyle={styles.heroTitle}>
                  Openbuy design system
                </Heading>
                <Stack direction="row" gap="xs" wrap>
                  <Button href="#components">Browse components</Button>
                  <Button href="#color" variant="secondary">
                    Tokens
                  </Button>
                </Stack>
              </div>
              <Lead highlight="Grok Bot's interface in light and dark," xstyle={styles.heroLead}>
                with ElevenLabs mesh gradients. Every value is a StyleX token.
              </Lead>
            </div>
            <AppWindowDemo />
          </Container>
        </section>

        {/* Color */}
        <Section
          id="color"
          title="Color"
          description={
            <>
              Measured on grok.com: #131211 canvas, #181716 cards, #201f1d nested panels and a solid
              #2b2927 hairline. Defined in <Code>colors</Code>.
            </>
          }
        >
          {COLOR_GROUPS.map((group) => (
            <Group key={group.title} title={group.title}>
              <TileGrid min="sm">
                {group.tokens.map((token) => (
                  <Swatch key={token} name={token} value={colors[token]} />
                ))}
              </TileGrid>
            </Group>
          ))}
        </Section>

        {/* Mesh & grain */}
        <Section
          id="light"
          title="Mesh and grain"
          description={
            <>
              Soft mesh gradients with film grain, sampled from ElevenLabs&apos; orbs and panels. Meshes live in{' '}
              <Code>gradients</Code>, the grain in <Code>effects.grain</Code>.
            </>
          }
        >
          <Group title="Mesh palettes">
            <TileGrid>
              {MESH_PALETTES.map((palette) => (
                <MeshTile key={palette} palette={palette} />
              ))}
            </TileGrid>
          </Group>
          <Group title="Orb: palettes">
            <Stack direction="row" gap="lg" wrap align="end">
              {MESH_PALETTES.map((palette) => (
                <Stack key={palette} gap="xs" align="center">
                  <Orb palette={palette} size="md" animated />
                  <Code>{palette}</Code>
                </Stack>
              ))}
            </Stack>
          </Group>
          <Group title="Orb: sizes, with halo">
            <Stack direction="row" gap="xl" wrap align="center">
              {ORB_SIZES.map((size) => (
                <Stack key={size} gap="xs" align="center">
                  <Orb palette="lavender" size={size} halo={size === 'lg' || size === 'xl'} />
                  <Code>{size}</Code>
                </Stack>
              ))}
            </Stack>
          </Group>
          <Group title="AmbientGlow">
            <TileGrid min="lg">
              {MESH_PALETTES.map((palette) => (
                <GlowTile key={palette} palette={palette} />
              ))}
            </TileGrid>
          </Group>
          <Group title="GradientPanel">
            <TileGrid min="lg">
              {PANELS.map((panel) => (
                <GradientPanel key={panel.palette} palette={panel.palette}>
                  <Heading level={3} size="sm">
                    {panel.title}
                  </Heading>
                  <Text size="sm" xstyle={styles.panelBody}>
                    {panel.body}
                  </Text>
                </GradientPanel>
              ))}
            </TileGrid>
          </Group>
          <Group title="Hues (solid accents)">
            <TileGrid min="sm">
              {HUES.map((hue) => (
                <Swatch key={hue} name={hue} value={hues[hue]} />
              ))}
            </TileGrid>
          </Group>
          <Group title="Utility gradients">
            <TileGrid>
              {UTILITY_GRADIENTS.map((name) => (
                <GradientTile key={name} name={name} value={gradients[name]} />
              ))}
            </TileGrid>
          </Group>
        </Section>

        {/* Typography */}
        <Section
          id="type"
          title="Typography"
          description="Geist and Geist Mono. Headlines at weight 525 with -0.01em tracking; buttons at 550 with -0.2px, as on grok.com."
        >
          {TYPE_SCALE.map(({ size, detail }) => (
            <Specimen key={size} label={`Heading size="${size}"`} detail={detail}>
              <Heading level={3} size={size}>
                Openbuy
              </Heading>
            </Specimen>
          ))}
          <Specimen label="Lead" detail="18 / 30px · white phrase, grey rest">
            <Lead highlight="Bots work with your entire team,">know your business and come back with finished work.</Lead>
          </Specimen>
          <Specimen label="Kicker" detail="13px · caps label + divider">
            <Kicker label="Openbuy">Your newest teammate</Kicker>
          </Specimen>
          <Specimen label="Eyebrow" detail="13px · 500 · grey">
            <Eyebrow>What a Bot can do</Eyebrow>
          </Specimen>
          <Specimen label='Text size="body" tone="body"' detail="14.5px · 75% white">
            <Text size="body" tone="body">
              Card descriptions sit a step below primary text.
            </Text>
          </Specimen>
          <Specimen label='Text size="sm" mono' detail="14px · Geist Mono">
            <Text size="sm" mono tone="secondary">
              const total = items.reduce((sum, item) =&gt; sum + item.price, 0);
            </Text>
          </Specimen>
        </Section>

        {/* Shape & space */}
        <Section id="shape" title="Shape and space" description="Radii, and spacing on a 4px grid.">
          <Group title="radii">
            <TileGrid min="sm">
              {RADII.map((name) => (
                <div key={name} {...stylex.props(styles.radiusTile)}>
                  <div {...stylex.props(styles.radiusBox, dynamic.radius(radii[name]))} />
                  <Code>{name}</Code>
                </div>
              ))}
            </TileGrid>
          </Group>
          <Group title="space">
            <div>
              {SPACING.map((name) => (
                <Specimen key={name} label={name}>
                  <div {...stylex.props(styles.spaceBar, dynamic.width(space[name]))} />
                </Specimen>
              ))}
            </div>
          </Group>
        </Section>

        {/* Components */}
        <Section
          id="components"
          title="Components"
          description={
            <>
              Import from <Code>@/components/ui</Code>. Every component accepts an <Code>xstyle</Code> prop
              for StyleX overrides.
            </>
          }
        >
          <Group title="Feature card (Card solid + panel + Tag)">
            <div {...stylex.props(styles.featureGrid)}>
              <Card as="article">
                <Heading level={3} size="lg">
                  Agents watch prices for you
                </Heading>
                <Text size="body" tone="body" xstyle={styles.cardDesc}>
                  Add anything to a list and get pinged the moment it drops below your target.
                </Text>
                <Card variant="panel" padding="none" xstyle={styles.panelList}>
                  {WATCHLIST.map((item) => (
                    <div key={item.name} {...stylex.props(styles.panelRow)}>
                      <span {...stylex.props(styles.check, item.done && styles.checkDone)} aria-hidden />
                      <Text as="span" size="sm" tone="primary">
                        {item.name}
                      </Text>
                      <Tag>{item.tag}</Tag>
                    </div>
                  ))}
                </Card>
              </Card>
              <Card as="article">
                <Heading level={3} size="lg">
                  Buy together, pay less
                </Heading>
                <Text size="body" tone="body" xstyle={styles.cardDesc}>
                  Pool orders with people near you. Everyone pays the bulk price once the group fills.
                </Text>
                <Card variant="panel" xstyle={styles.panelStack}>
                  <Stack direction="row" gap="xs" align="center">
                    <Orb palette="lavender" size="xs" />
                    <Text as="span" size="sm" weight="medium" tone="strong">
                      Group Buyer
                    </Text>
                    <Text as="span" size="xs" tone="tertiary">
                      8:02 AM
                    </Text>
                  </Stack>
                  <Text size="sm" tone="primary">
                    12 of 20 spots filled for the espresso grinder. Two more and the price drops 15%.
                  </Text>
                  <Stack direction="row" gap="xs">
                    <Button size="sm">Join</Button>
                    <Button size="sm" variant="secondary">
                      Share
                    </Button>
                  </Stack>
                </Card>
              </Card>
            </div>
          </Group>
          <Group title="Button: variants">
            <Stack direction="row" gap="xs" wrap align="center">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button disabled>Disabled</Button>
            </Stack>
          </Group>
          <Group title="Button: sizes (32 · 36 · 40px)">
            <Stack direction="row" gap="xs" wrap align="center">
              <Button size="sm" variant="secondary">
                Small
              </Button>
              <Button size="md" variant="secondary">
                Medium
              </Button>
              <Button size="lg" variant="secondary">
                Large
              </Button>
            </Stack>
          </Group>
          <Group title="Tag and Badge">
            <Stack direction="row" gap="xs" wrap align="center">
              <Tag>Renewal in 60 days</Tag>
              <Tag>Visited pricing twice</Tag>
              <Badge>Neutral</Badge>
              <Badge tone="accent" dot>
                Accent
              </Badge>
              <Badge tone="success" dot>
                Live
              </Badge>
              <Badge tone="warning" dot>
                Pending
              </Badge>
              <Badge tone="danger" dot>
                Failed
              </Badge>
              <Badge tone="glow" dot>
                New
              </Badge>
            </Stack>
          </Group>
          <Group title="Field">
            <div {...stylex.props(styles.fieldGrid)}>
              <Field label="Email" name="demo-email" type="email" placeholder="you@example.com" />
              <Field label="Display name" name="demo-name" placeholder="Ada" hint="Shown on your public profile." />
              <Field label="Password" name="demo-password" type="password" defaultValue="short" error="Must be at least 8 characters." />
              <Field label="Workspace" name="demo-workspace" defaultValue="openbuy" disabled />
            </div>
          </Group>
          <Group title="Checkbox">
            <Stack gap="sm" align="start">
              <Checkbox label="Monthly limit" name="demo-monthly" defaultChecked />
              <Checkbox label="Daily limit" name="demo-daily" />
              <Checkbox label="Ask the person for every purchase" name="demo-ask" hint="Every payment waits for their OK." />
              <Checkbox label="Refuse unsigned agents" name="demo-refuse" defaultChecked disabled />
            </Stack>
          </Group>
          <Group title="Card variants">
            <div {...stylex.props(styles.cardStage)}>
              <div {...stylex.props(styles.cardGrid)}>
                {CARD_VARIANTS.map((variant) => (
                  <Card key={variant} variant={variant}>
                    <Stack gap="xs">
                      <Eyebrow>{variant}</Eyebrow>
                      <Heading level={3} size="sm">
                        {CARD_COPY[variant].title}
                      </Heading>
                      <Text size="body" tone="body">
                        {CARD_COPY[variant].body}
                      </Text>
                    </Stack>
                  </Card>
                ))}
              </div>
            </div>
          </Group>
        </Section>
      </main>

      <footer {...stylex.props(styles.footer)}>
        <Container>
          <Text size="sm" tone="tertiary">
            Openbuy design system · built with StyleX
          </Text>
        </Container>
      </footer>
    </>
  );
}

const CARD_VARIANTS: CardVariant[] = ['solid', 'panel', 'glass', 'outline', 'glow'];

const CARD_COPY: Record<CardVariant, { title: string; body: string }> = {
  solid: { title: 'Solid', body: 'Grok feature card: #181716, 28px radius, no border.' },
  panel: { title: 'Panel', body: 'Nested in a card: #201f1d, 12px, hairline and soft shadow.' },
  glass: { title: 'Glass', body: 'Translucent and blurred, 24px, for use over media.' },
  outline: { title: 'Outline', body: 'Hairline only, for low-emphasis groups.' },
  glow: { title: 'Glow', body: 'Gradient hairline and halo, for one hero item.' },
};

const styles = stylex.create({
  hero: {
    paddingTop: { default: space.xxl, [media.md]: '80px' },
    paddingBottom: { default: space.xxxl, [media.md]: space.huge },
  },
  heroInner: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: { default: space.lg, [media.md]: '28px' },
  },
  heroGrid: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.lg]: '8fr 4fr' },
    alignItems: 'start',
    gap: { default: space.lg, [media.lg]: space.xxl },
    marginBottom: { default: space.xl, [media.md]: '48px' },
  },
  heroMain: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xl,
  },
  heroTitle: {
    maxWidth: '12ch',
  },
  heroLead: {
    maxWidth: '36ch',
    paddingTop: { default: 0, [media.lg]: space.xs },
  },
  panelBody: {
    color: colors.textOnMedia,
  },
  featureGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 420px), 1fr))',
    gap: space.lg,
  },
  cardDesc: {
    marginTop: '10px',
    marginBottom: space.lg,
    maxWidth: '52ch',
  },
  panelList: {
    display: 'flex',
    flexDirection: 'column',
  },
  panelRow: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    paddingBlock: space.sm,
    paddingInline: '14px',
    borderTopWidth: { default: '1px', ':first-child': 0 },
    borderTopStyle: 'solid',
    borderTopColor: colors.border,
  },
  check: {
    width: '18px',
    height: '18px',
    flexShrink: 0,
    borderRadius: radii.full,
    backgroundColor: colors.fillHover,
  },
  checkDone: {
    backgroundColor: colors.success,
  },
  panelStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
  },
  radiusTile: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: space.xs,
  },
  radiusBox: {
    width: '100%',
    height: '72px',
    backgroundColor: colors.surface,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
  },
  spaceBar: {
    height: '12px',
    borderRadius: radii.xs,
    backgroundImage: gradients.iridescent,
  },
  fieldGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
    gap: space.lg,
  },
  cardStage: {
    position: 'relative',
    padding: { default: space.md, [media.md]: space.xl },
    backgroundColor: colors.bg,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xxxl,
    overflow: 'hidden',
  },
  cardGrid: {
    position: 'relative',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))',
    gap: space.md,
  },
  footer: {
    marginTop: space.huge,
    paddingBlock: space.xl,
    borderTopWidth: '1px',
    borderTopStyle: 'solid',
    borderTopColor: colors.borderSubtle,
  },
});

const dynamic = stylex.create({
  radius: (value: string) => ({ borderRadius: value }),
  width: (value: string) => ({ width: value }),
});
