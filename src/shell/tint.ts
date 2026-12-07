// The backdrop's flat colour, changed straight on the page while something sweeps it from one
// colour to another (Pack Selection's carousel). Going through the store each frame re-rendered
// the app and its background on every frame of a swipe. Whoever changes it commits the colour it
// ends on to the store (setBgColor), whose next render agrees with the page.
//
// Two plain colour layers (Background.tsx): the base colour, and over it a second colour faded in
// by opacity. A sweep between two colours is the second one's opacity, which the compositor can
// animate on its own (a mix in sRGB, like PackSelection's mixColor), so it stays smooth on iOS
// while the page is busy.

let base: HTMLElement | null = null
let overlay: HTMLElement | null = null
let fade: Animation | null = null

/** Background's two colour layers register themselves here. */
export const registerTint = (el: HTMLElement | null) => void (base = el)
export const registerTintOverlay = (el: HTMLElement | null) => void (overlay = el)

/** Paints the backdrop `color` (#RRGGBBAA, opaque) now, ahead of the store; ends any fade. */
export function paintTint(color: string) {
  fade?.cancel()
  fade = null
  if (base) base.style.backgroundColor = color.slice(0, 7)
  if (overlay) overlay.style.opacity = '0'
}

/**
 * Animates the backdrop from `to` mixed with `other` by `mix[k]` (0: all `to`; one value per
 * evenly spaced keyframe, the last 0) to `to`, over `ms`. Painting or fading again ends it.
 */
export function fadeTint(to: string, other: string, mix: number[], ms: number) {
  paintTint(to)
  if (!overlay || ms <= 0) return
  overlay.style.backgroundColor = other.slice(0, 7)
  fade = overlay.animate(
    mix.map((m) => ({ opacity: m })),
    { duration: ms },
  )
}
