---
paths:
  - "src/screens/**"
  - "src/shell/**"
  - "src/ui/**"
  - "src/App.tsx"
  - "src/index.css"
---

# Screen design: decided looks

The app is the reference. "Unity" notes say how the original build differed; don't restore its behaviour.

- Unity "Selected" (sticky pressed look after tapping a normal button) is not reproduced; ToggleButton
  latches (tabs, timer buttons) are, via `selected`.
- Pressed buttons keep an opaque face (Unity's clip faded it to 58%), and so do the DM's disabled
  timer keys (Unity: 15%, which let the deck's black strip split each key in two).
- The DM screen's Objectives area ends under the shown panel's cards, with room to clear Next
  (Unity: a fixed 1949 tall, a screen's height of empty scroll under a short list).
- The selected Versus/Scenario tab is locked down: no hover/press effect.
- AssignPositions swap buttons are raised keys: face, outline and icon sink together onto the lip,
  inside a solid dark socket (Unity had no transition; sinking only the face let the light card show
  through above it).
- DM objective card names auto-shrink and stop short of the points badge (Unity let long names
  run underneath it).
- DM voting metric labels keep their native aspect (Unity stretched them into fixed boxes).
- Scroll views use native scrolling (iOS bounce), not Unity's ScrollRect elasticity/inertia.
- The back arrow is pinned 159 units from the top (Unity: 900 above centre, which drifts with the
  canvas height) and scrolls with the content on StartLocalGame/AssignGroups/AssignPositions
  (Unity kept it fixed over the scroll view). StartLocalGame adds top padding when the name list
  would put its instructions under the arrow (Unity overlapped them).
- AssignPositions scrolls only until the last team reaches mid-screen (Unity's Group List was a
  fixed 3000 tall).
- Screen changes animate (Unity switched panels instantly): pieces slide/launch/fall on springs,
  staggered from the tap, and the backdrop drifts. The tapped 3D button pops back up as its screen
  leaves. The round/new-game title card travels with the
  screens instead of fading in over a teal fill. `prefers-reduced-motion` gets short crossfades.
- 3D buttons push down over 120 ms (eased) and release over 180 ms; a quick tap stays down until the
  push has played, then clicks (Unity snapped in 0.05 s and clicked on release). Unity's sprites
  are reproduced in CSS, so the outline can't drift off the face on some screen sizes.
- Metric captions shrink to 70 (Unity 100) so long Icelandic names fit on one line.
- The menu's rulebook is translated text with the original icons (`shell/Rulebook.tsx`, icons cropped
  from the full-size art into `rulebook_*.png`), and its scroll area runs to the bottom of the safe
  area (Unity: one English-only image, "Frame 8", with "Open Data Privacy Page" baked in at the
  bottom, in a fixed 750-tall dropdown).
- The DM's metric vote writes the metric names as text in the word art's lettering (`ScriptLabel`),
  so they follow the language (Unity: English-only images, which said "Creative" for Creativity).
  A name that won't fit its spot moves the label and slot rows right, then shrinks, always keeping
  60 units from both screen edges (`metricRows` in `Voting.tsx`).
- Scoreboard: everyone tied for first is crowned, in silver (a single leader keeps the gold crown),
  and a tied game names every winner (Unity crowned only the first of them). Its captions and
  button, and the round/new-game title cards, are translated (Unity: English only). A key under
  the header says what the bars are (not in Unity): green, points from votes; red, points from
  corruptions. The header sits 35 units higher and the caption 30 lower to make room.
- Long names shrink rather than split or overflow (Unity let 12 wide letters run under the name
  list's edit icon, past group cards' ends, and break mid-word on the hand-off, the voting cards
  and the scoreboard): the name fields fit their text (`TmpInput fit`), the cards and pills keep it
  inside their rounded ends, and the scoreboard's rotated names shrink to fit their line.
- Score reveal: each phase is named big in the middle of the screen (word-art lettering; a name
  too wide for one line wraps onto two rather than shrinking), then lands: the name punches out,
  the screen shakes slightly and the bars shoot up (0.4 s; Unity grew them over 0.7 s with no
  callout). The caption under the key only names the winners (Unity named each phase there too).
  "Tap to skip" stands where the round button goes, which only rises in once the scores are in, so an
  early tap can't start the next round or wipe the final scores.
  A tap anywhere skips to the final scores (Unity: holding sped it up ×4). The e2e test taps to
  skip.
- Assign Groups: after Shuffle / All Solo the player cards fly to their new places, one after
  another from the top (`flyHome` in `shell/motion.ts`), and the list keeps its scroll position
  (Unity: the cards jumped there and the list scrolled back to the top).
- Group frames on Assign Groups and Assign Positions, and Topic Selection's topic box, are filled
  solid light teal (`ui/GroupFrame.tsx`; Unity's were see-through or translucent white, so the
  backdrop art showed through). A hovered drop target
  brightens its fill. Assign Groups' bottom "new group" is a dashed box with a "+" that fills while
  a card hovers over it (Unity: an empty frame with its own name field).
- Metric Selection flanks both slots with the same stars (`metric/SlotStar.tsx`, drawn like the
  digit art); Unity's "1" and "2" read as a ranking, but both metrics score alike. Voting keeps its
  1/2/3, which are ranks.
- Menu row labels shrink (down to 60) to end where their underline does, so long ones like
  Icelandic "Leiðbeiningar" stay on screen (Unity let them run on to the panel's off-screen edge).
- Background: the parliament diagrams are the team's Figma drawings of all 28 on the team's reference
  sheet (EU members, the UK and the EU) plus Iceland's (`chamber-*.svg`, see `reference/chambers/`),
  each scaled so its lines are Figma width 5 (the EU 664 wide). As in the team's setup, the big ones
  circle on the right ring, further apart, and the small ones on the left, closer together, ordered
  so neighbours never touch while spinning. Unity had 19 diagrams as PNGs, at uneven line widths, two
  stretched into other countries' boxes.
- Sound effects (Unity had none): see `sound.md`. The menu gains a Sound row (under Game Setup, above
  Rulebook). The cassette deck's are CC0 recordings (`public/sfx/CREDITS.md`); the rest are
  synthesized.
- Native apps: the status bar (and Android's navigation bar) stays visible (Unity ran fullscreen),
  so the canvas is a little shorter than the screen, and it fills the safe area's width with the
  UI a little bigger (see "Phones fill their width" in `ui.md`). Android's Back button closes the menu, else
  presses the screen's back arrow; screens without one ignore it, and the title screen leaves the
  app.
