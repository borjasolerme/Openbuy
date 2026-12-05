import type { ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { AmbientGlow, Code, Text } from '@/components/ui';
import type { GlowPlacement, MeshPalette } from '@/components/ui';
import { colors, media, radii, space } from '@/styles/tokens.stylex';
import { effects, meshes } from '@/styles/effects';

/** Responsive auto-fill grid for tiles. */
export function TileGrid({ min = 'md', children }: { min?: 'sm' | 'md' | 'lg'; children: ReactNode }) {
  return <div {...stylex.props(styles.grid, gridMin[min])}>{children}</div>;
}

/** Color token: a chip filled with the token, plus its name. */
export function Swatch({ name, value }: { name: string; value: string }) {
  return (
    <div {...stylex.props(styles.tile)}>
      <div {...stylex.props(styles.chip, styles.checker, dynamic.swatch(value))} />
      <Code>{name}</Code>
    </div>
  );
}

/** A mesh palette with its grain, as it appears on orbs and panels. */
export function MeshTile({ palette }: { palette: MeshPalette }) {
  return (
    <div {...stylex.props(styles.tile)}>
      <div {...stylex.props(styles.chip, styles.meshChip)}>
        <span {...stylex.props(styles.fill, meshes[palette])} />
        <span {...stylex.props(effects.grain)} />
      </div>
      <Code>{`mesh${palette[0].toUpperCase()}${palette.slice(1)}`}</Code>
    </div>
  );
}

/** A raw gradient token. */
export function GradientTile({ name, value }: { name: string; value: string }) {
  return (
    <div {...stylex.props(styles.tile)}>
      <div {...stylex.props(styles.chip, styles.gradientChip)}>
        <span {...stylex.props(styles.fill, dynamic.image(value))} />
      </div>
      <Code>{name}</Code>
    </div>
  );
}

/** A live AmbientGlow in a framed preview. */
export function GlowTile({ palette, placement = 'center' }: { palette: MeshPalette; placement?: GlowPlacement }) {
  return (
    <div {...stylex.props(styles.tile)}>
      <div {...stylex.props(styles.glowFrame)}>
        <AmbientGlow palette={palette} placement={placement} intensity="vivid" />
      </div>
      <Code>{`<AmbientGlow palette="${palette}" />`}</Code>
    </div>
  );
}

/** Generic labelled specimen (radii, spacing, type). */
export function Specimen({ label, detail, children }: { label: string; detail?: string; children: ReactNode }) {
  return (
    <div {...stylex.props(styles.specimen)}>
      <div {...stylex.props(styles.specimenLabel)}>
        <Code>{label}</Code>
        {detail ? (
          <Text as="span" size="xs" tone="tertiary" mono>
            {detail}
          </Text>
        ) : null}
      </div>
      <div {...stylex.props(styles.specimenBody)}>{children}</div>
    </div>
  );
}

const styles = stylex.create({
  grid: {
    display: 'grid',
    gap: space.md,
  },
  tile: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: space.xs,
    minWidth: 0,
  },
  chip: {
    position: 'relative',
    isolation: 'isolate',
    width: '100%',
    height: '72px',
    overflow: 'hidden',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  // Checkerboard so translucent tokens (fills, borders) stay visible.
  checker: {
    backgroundColor: colors.bg,
    backgroundSize: '12px 12px',
    backgroundPosition: '0 0, 6px 6px',
  },
  meshChip: {
    height: '160px',
    borderRadius: radii.xl,
  },
  gradientChip: {
    height: '120px',
    backgroundColor: colors.bg,
  },
  fill: {
    position: 'absolute',
    inset: 0,
  },
  glowFrame: {
    position: 'relative',
    width: '100%',
    height: '200px',
    overflow: 'hidden',
    backgroundColor: colors.bg,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: colors.border,
    borderRadius: radii.xl,
  },
  specimen: {
    display: 'grid',
    gridTemplateColumns: { default: '1fr', [media.md]: '200px 1fr' },
    alignItems: 'center',
    gap: { default: space.xs, [media.md]: space.lg },
    paddingBlock: space.md,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: colors.borderSubtle,
  },
  specimenLabel: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: space.xxs,
  },
  specimenBody: {
    minWidth: 0,
  },
});

const gridMin = stylex.create({
  sm: { gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' },
  md: { gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' },
  lg: { gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' },
});

// Token values are `var(--hash)` strings at runtime, so they can be passed
// into dynamic styles to render any token without listing it twice.
const dynamic = stylex.create({
  swatch: (value: string) => ({
    backgroundImage: `linear-gradient(${value}, ${value}), conic-gradient(#ffffff0a 25%, transparent 0 50%, #ffffff0a 0 75%, transparent 0)`,
  }),
  image: (value: string) => ({
    backgroundImage: value,
  }),
});
