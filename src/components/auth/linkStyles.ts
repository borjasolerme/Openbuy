import * as stylex from '@stylexjs/stylex';
import { colors, fontWeights } from '@/styles/tokens.stylex';

export const linkStyles = stylex.create({
  link: {
    fontWeight: fontWeights.medium,
    color: colors.text,
    textDecoration: 'underline',
    textDecorationColor: { default: colors.borderStrong, ':hover': colors.text },
    textUnderlineOffset: '3px',
  },
});
