'use client';

import { useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Button } from '@/components/ui';
import { colors, fonts, fontSizes, media, radii, space } from '@/styles/tokens.stylex';

/** One line of shell with a copy button. */
export function InstallCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div {...stylex.props(styles.bar)}>
      <code {...stylex.props(styles.code)}>
        <span aria-hidden {...stylex.props(styles.prompt)}>
          $
        </span>
        {command}
      </code>
      <Button
        variant="ghost"
        size="sm"
        aria-label={copied ? 'Copied' : `Copy “${command}”`}
        onClick={() => void navigator.clipboard.writeText(command).then(() => setCopied(true))}
      >
        {copied ? 'Copied' : 'Copy'}
      </Button>
      <span role="status" {...stylex.props(styles.srOnly)}>
        {copied ? 'Copied to the clipboard' : ''}
      </span>
    </div>
  );
}

const styles = stylex.create({
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    width: '100%',
    maxWidth: '440px',
    paddingBlock: space.xxs,
    paddingInlineStart: space.md,
    paddingInlineEnd: space.xxs,
    backgroundColor: colors.surfaceRaised,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.full,
  },
  code: {
    flexGrow: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    fontFamily: fonts.mono,
    // 12px on phones so the whole command fits next to the button.
    fontSize: { default: fontSizes.xs, [media.sm]: fontSizes.label },
    color: colors.text,
    textAlign: 'start',
  },
  prompt: {
    marginInlineEnd: space.xs,
    color: colors.textTertiary,
    userSelect: 'none',
  },
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
});
