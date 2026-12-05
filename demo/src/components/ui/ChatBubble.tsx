import type { HTMLAttributes, ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { colors, fontSizes, radii, space } from '@/styles/tokens.stylex';

export type ChatBubbleProps = Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'> & {
  /** user: light bubble on the right. agent: translucent bubble on the left. */
  from: 'user' | 'agent';
  xstyle?: stylex.StyleXStyles;
  children: ReactNode;
};

/** Grok Bot chat bubble. Place inside a column flex container. */
export function ChatBubble({ from, xstyle, children, ...rest }: ChatBubbleProps) {
  return (
    <div {...rest} {...stylex.props(styles.base, from === 'user' ? styles.user : styles.agent, xstyle)}>
      {children}
    </div>
  );
}

const styles = stylex.create({
  base: {
    maxWidth: '78%',
    paddingBlock: space.xs,
    paddingInline: space.sm,
    fontSize: fontSizes.sm,
    lineHeight: '20px',
    letterSpacing: '-0.15px',
    whiteSpace: 'pre-wrap',
    borderRadius: radii.xl,
  },
  user: {
    alignSelf: 'flex-end',
    color: colors.bubbleUserText,
    backgroundColor: colors.bubbleUser,
  },
  agent: {
    alignSelf: 'flex-start',
    color: colors.bubbleAgentText,
    backgroundColor: colors.bubbleAgent,
  },
});
