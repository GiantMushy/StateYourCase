---
paths:
  - "android/**"
  - "ios/**"
  - "capacitor.config.ts"
  - "src/native.ts"
  - "src/platform.ts"
  - "src/haptics.ts"
  - "src/ui/Stage.tsx"
  - "src/dev/tour.ts"
  - "scripts/*smoke*"
  - ".github/workflows/ios-*.yml"
  - "docs/*.md"
---

# Native apps and device smoke tests

- **Native app (Android, iOS):** the window is edge to edge. `Stage` lays the canvas out in the
  safe area (Android: Capacitor injects `--safe-area-inset-*`; iOS: WKWebView reports
  `env(safe-area-inset-*)` thanks to `viewport-fit=cover`) while the backdrop and overlay cover the
  whole window; overlay content (Menu, Transition) offsets itself by `useStage().safe`. The soft
  keyboard shrinks the web view (Android natively; iOS through the Capacitor Keyboard plugin's
  `resize: 'native'`, which `android.includePlugins` keeps out of the Android build), so there the
  layout keeps its size and pans up to keep the focused field visible. The web build has no insets
  and is laid out exactly as before. On iPad the web view is forced to mobile content mode
  (`ios.preferredContentMode`): desktop-class browsing's text autosizing inflated small captions.
  In the iOS Simulator, a Mac keyboard hides the software keyboard; type with the on-screen keys
  (or turn off I/O → Keyboard → Connect Hardware Keyboard) to test the pan.

## Smoke tests

**Before any TestFlight build, run `npm run ios:smoke`** (`scripts/ios-smoke.sh`): it builds a
screen-tour app (`VITE_TOUR=1`, `src/dev/tour.ts`), runs it on an iPhone 13, an iPhone 17 Pro and an
iPad Pro 13-inch (M4) simulator (`--all`: every installed iPhone/iPad model, but each booted simulator
keeps 2-4 GB of disk, and that filled a 228 GB Mac), and saves each screen plus a held 3D button to
`test-results/ios-smoke/<device>/`
(with a `sheet.png` contact sheet). The tour ends with its animations (forward/back transitions,
the Assign Groups fly-in, the score reveal, the next-round and new-game title cards), each
recorded as a clip (`NN-name.mp4`, plus a film strip when ffmpeg is installed). Review the sheets
and clips, then play a round on a simulator by hand. `SMOKE_PARALLEL` / `SMOKE_TIMEOUT` set how
many simulators run at once and how long each may take. Without a Mac, run it and the TestFlight
upload on GitHub's macOS runners: see `docs/ios-cloud.md`.

**Android:** `node scripts/android-smoke.mjs` (Windows or macOS, with an emulator running) does the
same on Android: it runs the tour once per display profile (by default Samsung Galaxy S24, S24
Ultra at WQHD+, A05, Z Fold6 cover screen and Tab S9, set with `wm size` / `wm density`), with
device screenshots, every 3D button's box (`buttons.json`) and each animation recorded on the device
and cut into a film strip, in `test-results/android-smoke/<profile>/`.
