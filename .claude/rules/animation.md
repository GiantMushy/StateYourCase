---
paths:
  - "src/screens/**"
  - "src/shell/**"
  - "src/ui/**"
  - "src/App.tsx"
  - "src/index.css"
---

# Animation and screen transitions

**Screen transitions** (`shell/motion.ts`, not in Unity): every `setScreen` carries a `NavKind`:
`forward` (default) slides left, `back` (pass it from back arrows) slides right, `newGame` drops down
and `nextRound` lifts up; the last two run through `playTransition(text, kind, action)`, whose
title card travels between the screens and runs `action` as it leaves. The leaving screen is a DOM
snapshot (its React tree has already unmounted); the arriving screen is measured one frame after
mount and split into pieces (overlapping elements move as one rigid group) animated with WAAPI on
the `translate`/`rotate` properties. Pieces never scale or stretch. Transition and fly-in
animations are created paused and set off once the frame that first draws them is done
(`setOff`): WebKit starts an animation's clock when it is created, and that frame can take
80-350 ms on iOS, which turned the short slides and the Assign Groups fly-in into cuts. While
they wait, their elements get `will-change` (WebKit only builds a GPU layer once an animation
runs, which held the screen a few frames behind the clock), and on WebKit only they hold their
first pose 50 ms more once set off (`LEAD_IN`: the compositor gets them 1-3 frames late). A
sideways slide's leaving pieces wait for the arriving ones, so both set off together. Flying
Assign Groups cards are raised over the (filled) group boxes until they land. The leaving snapshot keeps the old stage's size
and place when the new screen's `minHeight` resizes the stage (`keepSnapshotPlace`). Don't give screen elements
inline `translate`/`rotate` styles of their own: the transition would override them while it
plays. A 3D button's cap is marked `data-cap` so the snapshot can let a pressed one rise again.

## Performance

- **Animation cost on phones:** animate `transform` or `opacity`, not sizes: resizing a sliced
  `Img` re-lays out and redraws its canvas every frame. Don't stack separately sliced `Img`s with
  edges in the same place (e.g. a face flush with its outline): each canvas snaps to device pixels
  on its own, so on some screen sizes one edge peeks out as a light line. `ui/slab.ts` draws such
  shapes in CSS instead.
- **Keep the main thread out of animations:** screen transitions run on the GPU compositor (WAAPI
  on `translate`/`rotate`), so they stay smooth while a screen mounts, as long as nothing else
  ties frames to the main thread. A `useFrame` loop must stop when nothing moves (pass `active`):
  a loop that never stops (the menu's used to) makes every frame wait on the main thread. Don't
  animate or toggle inherited properties like `visibility` on containers that screens mount
  into: every `transition: all` inside picks it up as a main-thread animation. In dev, each
  transition's setup is a User Timing measure (`motion: leave` / `motion: enter`); a Performance
  trace should show no `Animation` events with `compositeFailed`. Don't drive a motion by setting
  React state every frame: re-rendering a whole screen per frame (the DM screen's tape swap did)
  stalled iPads. The tape swap is WAAPI keyframes sampled from its curves, set off with `setOff`,
  with a shadow drawn once and faded (not an animated `filter`); its counter reads a `Clock`
  (`dm/timer.ts`), so only the readout redraws as the time changes. Pack Selection's carousel
  writes its cards' transforms and the backdrop's tint (`shell/tint.ts`) straight to the page
  while a finger drags it, then hands the spring home to the compositor as keyframes (the tint as
  an opacity fade between two plain colour layers) and commits the colour to the store once it
  settles. A swipe used to re-render the app every frame, and a frame loop stepping the spring
  from script still stuttered on iOS. Motion that never ends (the Scoreboard crown's bob, the
  cassette reels) is a CSS animation, not a frame loop.
- **Slides are about ten frames long:** `SLIDE` is 90% home in 125 ms. At omega 44 it went most
  of the way in four 60 Hz frames, a third of the screen in one, so one late frame on iOS turned
  a slide into a jump. Keep a spring's per-frame step small rather than making it faster.
