---
paths:
  - "src/screens/**"
  - "src/shell/**"
  - "src/ui/**"
  - "src/App.tsx"
  - "src/index.css"
  - "src/assets/**"
---

# UI primitives and rendering

The stage emulates Unity's CanvasScaler (1080×1920, match 0.5) with CSS `zoom`, so **every px value
in the code is a Unity canvas unit**. Copy Inspector numbers directly.

- `Rect` — RectTransform. `a=[minX,minY,maxX,maxY]` anchors, `pivot`, `pos` (anchoredPosition),
  `size` (sizeDelta), `scale`, `rot`. Unity y is *up*; `Rect` converts. `STRETCH = [0,0,1,1]`.
  `flow` = child of a layout group (relative, sized by `size`, positioned by parent flexbox).
- `Img` — Image. `sprite` (Unity sprite name, see `src/assets/spriteManifest.json`), `color`
  (`#RRGGBBAA`, multiplied like Unity), `sliced` + `ppu` (pixelsPerUnitMultiplier) + `spritePpu`
  (the sprite's PixelsPerUnit when the dump shows e.g. `ppu1.2/140` → `ppu={1.2} spritePpu={140}`),
  `preserve`. Without rect props it fills its parent (an Image on the same GameObject).
- `Text` — TextMeshPro. `fontSize`, `auto=[min,max]`, `color`, `align` (TMP names: `Center`,
  `Left`, `TopLeft`, `MidlineLeft`…), `margin=[l,t,r,b]`, `cs` (characterSpacing), `ls`, `smallCaps`.
- `Button3D` — the chunky "Button Default" animator button (press-down, disabled tint, hover 1.05).
  Drawn with CSS borders from the sprites' geometry (`ui/slab.ts`), not 9-slice bitmaps; the 3D
  lip is a ring drawn underneath (`lipRing`), not a box-shadow, which leaves a hairline seam where
  it meets the border. Likewise the face is its own layer reaching halfway under the outline
  (`faceUnderRing`), not the outline's background clipped to its inside: there the two
  anti-aliased edges coincided and the background showed through along the curved corners at
  every Samsung density. Only its cap moves (a transform). `CassettButton` (timer keys) and the
  `Popup` card are built the same way. Never let a fill's edge coincide with an outline's.
- `ScriptLabel` — a word in the script lettering of Unity's word art (Oleo Script Bold, white face,
  dark outline, 3D lip), for words that only existed as English art. Shrinks to `maxWidth`.
- `Popup` — a card over the screen (dims it, blocks taps; Android Back cancels; `closable` adds ✕
  and tap-outside), with `PopupText` / `PopupButtons`; `ConfirmDialog` is a yes/no one. Popups render
  through `ScreenPopup` into the screen's last child, so they can be declared anywhere in a screen
  (e.g. inside a scroll view) and still cover it.
- `TintButton` — Unity ColorTint button (brightness 0.96 hover / 0.78 pressed, 0.1s fade).
- `useButton` — Unity Selectable pointer semantics (click on release inside; leaving cancels).
- `useDragGesture` / `dropTargetAt` / `DragGhost` — card drag & drop with Unity thresholds.
- `anim.ts` — `useFrame`, `lerpStep` (Unity `Lerp(a,b,dt*speed)`), easing, `tween`.
- `BackButton` (`useBackHandler` lets anything else answer Android's Back), `Screen`.
- `EDGE_MARGIN` (`ui/Stage.tsx`): the 60 units that layouts adapting to the screen width keep from
  its left and right edges.

Images are drawn as leaf layers *behind* their GameObject's children, matching Unity draw order.
Later siblings draw on top.

## Rendering notes

- **Linear colour space:** the Unity project blends in linear space, so translucent overlays look
  lighter than browser (sRGB) blending. `Img` and `Text` convert alpha via `ui/linearBlend.ts`
  (calibrated over the teal background). Use their `color`/`opacity` props rather than raw CSS
  opacity for translucent UI.
- **9-slice:** sliced `Img`s render through `SlicedCanvas` — a canvas drawn at device resolution
  with slice boundaries snapped to whole pixels (CSS border-image cracks under scaling/motion).
  It redraws on layout resize; transforms just scale the bitmap.
- **Phones fill their width:** a phone's canvas spans the whole window (the safe area in the
  native app), so a window wider than the reference phone's 390×844 gets a slightly shorter canvas
  and slightly bigger UI. The native app's safe area always is (iPhone 16: 393×759, a 1036×2001
  canvas, 6% bigger than the phone's). It stops at `PHONE_MIN_HEIGHT` (2000), where every screen
  fits; a squatter one (iPhone SE) is pillarboxed slightly. Layouts near the top or bottom must
  hold at 2000: Topic Selection closes up its spacing, and the Scoreboard header shrinks clear of
  the menu's tab (`menuTabBottom`; on iOS the tab is raised out of its way). Check phone layouts
  with `&native=1` and real insets (`&ios=1` for iPhones).
- **Wide windows (iPad, landscape):** from aspect 0.65 (`TABLET_MIN_ASPECT`; blended in from 0.6)
  `Stage` caps the canvas aspect at the reference phone's (390×844), so a wide window gets exactly
  the phone canvas (979×2118), centred. Screens whose bottom button sits lower than the standard
  Next (-750) pass a `minHeight` (see `MIN_HEIGHT` in `App.tsx`): on wide windows they get a
  taller, narrower canvas so that button lands at the standard height (eased in as the window
  widens; phones ignore it). The `backdrop` (Background) and `overlay` (Transition, Menu) span
  the whole window at the screens' common scale;
  the Menu is anchored to the window's top-right and opens exactly as far in as on the phone
  (its right edge just off-screen), whatever the window's width.
  PackSelection uses `bleedX` on wide windows: the carousel draws into the side bands, the
  neighbour cards spread out (fully beside the front card when there is room) and the faded-out
  slots are pulled inside the window, so cards fade in/out instead of being cut at an edge.
- **Line height:** `Text` uses TMP's faceInfo line heights (Iceland 0.97em, Liberation 1.15em).
- **Measuring under zoom:** `clientWidth`/`scrollWidth`/`scrollHeight` are whole CSS pixels rounded
  after the stage zoom (~0.36 on a phone), so in canvas units they can be off by ~1/zoom, and by
  different amounts on different screen sizes. Compare an element with itself where possible and
  allow that much slack (see `Text` auto-size). Check layout changes on an iPhone 13-size simulator
  (390×844) as well as a newer one.
- **Auto-size words:** `Text` auto-size only accepts a size if the widest word fits on its line
  (measured with canvas text metrics: under CSS zoom WebKit misreports sideways overflow), so text
  shrinks before a word is split.
