// CSS versions of Unity's flat button sprites, shared by the 3D buttons (Button3D, CassettButton).
// The sprites are single-colour rounded rectangles with circular corners as big as their 9-slice
// border: "Square" 78 px, "Sharp" 40 px. Their outlines are 16 px rings, and the raised variants
// ("Button Border Square/Sharp") add a 16 px lip below at 75% brightness. Drawn as CSS borders
// they stay crisp and aligned on every screen size, unlike stacked 9-slice bitmaps whose edges
// could drift a device pixel apart (a light line under the outline on some iPhones).
import type { CSSProperties } from 'react'
import { linearAlpha } from './linearBlend'
import { parseColor } from './sprites'

/** Corner radius in sprite px. */
export const CORNER = { Square: 78, Sharp: 40 }
/** Ring and lip thickness in sprite px. */
export const RING = 16
export const LIP = 16
/** Lip pixels are 192/255 grey before tinting. */
export const LIP_SHADE = 192 / 255

/** Canvas units per sprite px, as Unity scaled the 9-slice (sprite PPU × pixelsPerUnitMultiplier). */
export const spriteUnit = (spritePpu: number, ppu: number) => 100 / (spritePpu * ppu)

/**
 * Push down over ~7 frames (ease-out quad, so the travel is visible rather than front-loaded),
 * settle back a little slower (ease-out cubic); hover (mouse only) eases.
 */
export const PRESS = { ms: 120, easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)' }
export const RELEASE = { ms: 180, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' }
export const HOVER = { ms: 250, easing: 'cubic-bezier(0.45, 0, 0.25, 1)' }

/**
 * The lip under a raised slab: the slab's outline one lip lower, as a ring drawn *underneath* the
 * slab (place it first, offset down by the lip). Not a box-shadow: an outer shadow stops exactly
 * at the slab's anti-aliased edge, and the two half-covered rows of pixels there let the
 * background show through as a hairline seam between the border and the lip. This ring's bottom
 * band reaches up under the slab's bottom border, so that edge always lies on solid colour, and
 * its sides stay under the slab's border, hidden even behind a translucent (disabled) face.
 * `u`: canvas units per sprite px; `radius`: the slab's corner radius in sprite px.
 */
export const lipRing = (u: number, radius: number, color: string): CSSProperties => ({
  boxSizing: 'border-box',
  // Separate style/colour/width (no `border` shorthand next to a `borderTop`): React warns when
  // a re-render updates a shorthand alongside its longhands.
  borderStyle: 'solid',
  borderColor: color,
  borderWidth: `0 ${RING * u}px ${(RING + LIP) * u}px`,
  borderRadius: `0 0 ${radius * u}px ${radius * u}px`,
  pointerEvents: 'none',
})

/**
 * A slab's face as its own layer, reaching halfway under its outline ring: place it first, then
 * the ring (a border with no background) on top. Clipping the face to the ring's inside instead
 * (background-clip: padding-box) puts the face's anti-aliased edge exactly on the ring's inner
 * one, and along the curved corners the two half-covered pixels let the background show through
 * as a faint seam (seen on Android at 2.8× and 3.75×). Reaching under the ring, the face's own
 * edge is hidden by the ring's solid middle, the ring's inner edge always lies on face colour,
 * and the ring's outer edge still meets only the background (no light fringe outside).
 * `u`: canvas units per sprite px; `radius`: the slab's corner radius in sprite px.
 */
export const faceUnderRing = (u: number, radius: number, color: string): CSSProperties => ({
  position: 'absolute',
  inset: (RING / 2) * u,
  borderRadius: (radius - RING / 2) * u,
  backgroundColor: color,
  pointerEvents: 'none',
})

/** Transform transition for a cap that is (or is not) pressed. */
export const capTransition = (down: boolean) => {
  const m = down ? PRESS : RELEASE
  return `transform ${m.ms}ms ${m.easing}`
}

/**
 * Unity colour as CSS: RGB optionally shaded like a grey sprite pixel (clamped), alpha optionally
 * scaled, and converted so it blends like Unity's linear colour space (see linearBlend.ts).
 */
export function cssColor(hex: string, shade = 1, opacity = 1) {
  const c = parseColor(hex)
  const ch = (v: number) => Math.min(255, v * shade * 255)
  return `rgba(${ch(c.r)}, ${ch(c.g)}, ${ch(c.b)}, ${linearAlpha(c, c.a * opacity)})`
}
