import * as stylex from '@stylexjs/stylex';
import { gradients } from './tokens.stylex';

export type MeshPalette = 'lavender' | 'ember' | 'dusk' | 'moss' | 'pearl';

export const MESH_PALETTES: readonly MeshPalette[] = ['lavender', 'ember', 'dusk', 'moss', 'pearl'];

/** Mesh gradient fills, one per palette. Combine with `effects.grain`. */
export const meshes = stylex.create({
  lavender: { backgroundImage: gradients.meshLavender },
  ember: { backgroundImage: gradients.meshEmber },
  dusk: { backgroundImage: gradients.meshDusk },
  moss: { backgroundImage: gradients.meshMoss },
  pearl: { backgroundImage: gradients.meshPearl },
});

/**
 * Reusable visual effects, shared by several components.
 */
export const effects = stylex.create({
  /**
   * Film grain layer (ElevenLabs uses a noise texture at 50% with
   * mix-blend-mode: overlay). Place it as an absolutely positioned child
   * above a mesh. Overlay keeps pure black black, so it only textures color.
   */
  grain: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
    backgroundImage: gradients.grain,
    backgroundSize: '220px 220px',
    mixBlendMode: 'overlay',
    opacity: 0.55,
  },

  /**
   * 1px gradient hairline around a dark fill.
   * Needs `borderWidth`/`borderStyle` set; this makes the border transparent.
   *
   * gradients.glowBorder has two layers: the fill is clipped to the
   * padding-box and the gradient to the border-box, so only the 1px border
   * shows the gradient.
   */
  glowBorder: {
    borderColor: 'transparent',
    backgroundImage: gradients.glowBorder,
    backgroundOrigin: 'border-box',
    // Valid CSS (one value per background layer), but the StyleX lint rule
    // only accepts a single keyword.
    // eslint-disable-next-line @stylexjs/valid-styles
    backgroundClip: 'padding-box, border-box',
  },
});
