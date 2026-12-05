import * as stylex from '@stylexjs/stylex';
import { ChatBubble, Orb, Text } from '@/components/ui';
import type { MeshPalette } from '@/components/ui';
import { colors, fontSizes, fontWeights, media, radii, shadows, sizes, space } from '@/styles/tokens.stylex';

const AGENTS: { palette: MeshPalette; name: string; preview: string; active?: boolean }[] = [
  { palette: 'ember', name: 'Deal Scout', preview: 'Found 3 price drops on your list', active: true },
  { palette: 'lavender', name: 'Group Buyer', preview: '12 of 20 joined the order' },
  { palette: 'dusk', name: 'Price Watch', preview: 'Headphones hit your target' },
  { palette: 'moss', name: 'Returns', preview: 'Label ready for pickup' },
];

/**
 * Grok-style app window: solid frame (#201f1d, 28px, hairline, warm shadow),
 * #1b1b19 sidebar and #252524 main pane, as rendered on grok.com/product/bot.
 * Traffic lights, sidebar of agents
 * (ElevenLabs orbs as avatars), chat bubbles and a pill composer.
 * Decorative showcase, not a working chat.
 */
export function AppWindowDemo() {
  return (
    <div role="group" aria-label="Example chat window" {...stylex.props(styles.window)}>
      <aside {...stylex.props(styles.sidebar)}>
        <div aria-hidden {...stylex.props(styles.lights)}>
          <span {...stylex.props(styles.light, styles.red)} />
          <span {...stylex.props(styles.light, styles.yellow)} />
          <span {...stylex.props(styles.light, styles.green)} />
        </div>
        <ul {...stylex.props(styles.agentList)}>
          {AGENTS.map((agent) => (
            <li key={agent.name} {...stylex.props(styles.agent, agent.active && styles.agentActive)}>
              <Orb palette={agent.palette} size="xs" xstyle={styles.agentOrb} />
              <div {...stylex.props(styles.agentText)}>
                <span {...stylex.props(styles.agentName)}>{agent.name}</span>
                <span {...stylex.props(styles.agentPreview)}>{agent.preview}</span>
              </div>
            </li>
          ))}
        </ul>
      </aside>

      <div {...stylex.props(styles.main)}>
        <div {...stylex.props(styles.topBar)}>
          <span {...stylex.props(styles.agentPill)}>
            <Orb palette="ember" size="xs" xstyle={styles.pillOrb} />
            Deal Scout
          </span>
        </div>
        <div {...stylex.props(styles.thread)}>
          <Text as="span" size="xs" tone="tertiary" xstyle={styles.timestamp}>
            Friday 7:48 AM
          </Text>
          <ChatBubble from="agent">
            Morning! Three items on your list dropped overnight. The headphones are now 18% below
            your target price.
          </ChatBubble>
          <ChatBubble from="user">nice, grab the headphones</ChatBubble>
          <ChatBubble from="agent">Done. Ordered with free returns until March 2.</ChatBubble>
        </div>
        <div {...stylex.props(styles.composer)}>
          <span {...stylex.props(styles.placeholder)}>Message Deal Scout</span>
          <span aria-hidden {...stylex.props(styles.send)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
          </span>
        </div>
      </div>
    </div>
  );
}

const styles = stylex.create({
  window: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.md]: '280px 1fr' },
    minHeight: '460px',
    overflow: 'hidden',
    backgroundColor: colors.windowFrame,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xxxl,
    boxShadow: shadows.window,
  },
  sidebar: {
    display: { default: 'none', [media.md]: 'flex' },
    flexDirection: 'column',
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.windowSidebar,
  },
  lights: {
    display: 'flex',
    gap: space.xs,
    paddingInline: space.xxs,
  },
  light: {
    width: '12px',
    height: '12px',
    borderRadius: radii.full,
  },
  red: { backgroundColor: colors.windowRed },
  yellow: { backgroundColor: colors.windowYellow },
  green: { backgroundColor: colors.windowGreen },
  agentList: {
    display: 'flex',
    flexDirection: 'column',
    gap: space.xxs,
    listStyle: 'none',
  },
  agent: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    padding: space.xs,
    borderRadius: radii.lg,
  },
  agentActive: {
    backgroundColor: colors.fill,
  },
  agentOrb: {
    width: '36px',
    height: '36px',
  },
  agentText: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
  },
  agentName: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
    color: colors.textStrong,
  },
  agentPreview: {
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontSize: fontSizes.label,
    color: colors.textSecondary,
  },
  main: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    padding: space.md,
    backgroundColor: colors.windowMain,
  },
  topBar: {
    display: 'flex',
    justifyContent: 'center',
  },
  agentPill: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.xs,
    height: sizes.controlSm,
    paddingInlineStart: '6px',
    paddingInlineEnd: space.sm,
    fontSize: fontSizes.label,
    fontWeight: fontWeights.medium,
    color: colors.textStrong,
    backgroundColor: colors.fill,
    borderRadius: radii.full,
  },
  pillOrb: {
    width: '20px',
    height: '20px',
  },
  thread: {
    flexGrow: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: space.sm,
    paddingBlock: space.lg,
  },
  timestamp: {
    alignSelf: 'center',
  },
  composer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    height: '46px',
    paddingInlineStart: space.md,
    paddingInlineEnd: '6px',
    backgroundColor: colors.fill,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.full,
  },
  placeholder: {
    fontSize: fontSizes.sm,
    color: colors.textTertiary,
  },
  send: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    color: colors.textInverse,
    backgroundColor: colors.emphasis,
    borderRadius: radii.full,
  },
});
