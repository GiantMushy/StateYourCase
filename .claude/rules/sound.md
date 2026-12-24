---
paths:
  - "src/audio/**"
  - "public/sfx/**"
  - "scripts/sfx-preview.mjs"
  - "src/screens/dm/**"
  - "src/screens/scoreboard/**"
  - "src/ui/useButton.ts"
---

# Sound

Unity had no audio. Every sound is synthesized with the Web Audio API, except the cassette deck's,
which are recordings of real decks (CC0, `public/sfx/deck/*.wav`, credited in
`public/sfx/CREDITS.md`). The palette is tactile, not cartoonish (an adult party game): knocks, clicks and clacks modelled on
real plastic, wood and metal (`hit`: modal synthesis, decaying resonances plus contact noise,
rendered into a short buffer; `addModes`/`addBurst`/`addScrape` for mechanisms whose parts
strike a millisecond apart), cards on a table, clock ticks, and a warm electric-piano chord
(`keys`) for the few musical moments (the jingle, the winners, the title cards).

- **Calling sounds:** `sfx.*` from `src/audio` in event handlers and at animation start points,
  never per frame. Buttons get theirs through `useButton`'s `sound` (press, click, tap while
  disabled): `Button3D` defaults to `BUTTON` (a deep "thock" down, a crisp "tock" up), `TintButton`
  to `TICK` when it shows something (an invisible hit area is silent); pass `sound={null}` to
  silence one. Drags use `dragSounds()` (pick-up, a tick per new place, then drop / swap / back).
- **Variation:** every voice gets a seeded random source, and its resonances, timings and levels
  shift a little each play; the 3D buttons rotate three key shapes (`Rotation`, never one three
  times running). The corruption card's flip is the same for every card (the table must not hear
  which card someone got), and so is the DM's corruption stamp.
- **The deck (DM screen):** recordings of real decks, cut to single events (CC0 on Freesound: a
  cassette player's buttons, 680832, for the presses and a key thrown back up; a Tascam 424's eject
  and insert, 504514; see `public/sfx/CREDITS.md`). `samples.ts` loads them once the context exists
  (~140 kB; the iOS app serves audio files with a non-HTTP response, which `fetch` reports as
  status 0, so the loader must not require `ok`: build 5 played the stand-ins on iPhones; the iOS
  smoke test reports `sfx status 0 recordings 7/7` per device); until then, or if one fails, the voice plays its synthesized stand-in, which was
  matched to the same recordings: a crunch, not a tone (broadband noise, spectral centre ~5 kHz,
  ~50% of the energy at 250 Hz-1 kHz, ~30% at 1-4 kHz; body resonances ~330/395/680/890 Hz,
  1.3/1.7/2.4 kHz; two impacts ~15 ms apart after a noisy lead-in; 30 dB down in 50-65 ms).
  Play/Pause take turns among three presses, Stop has its own (`deck/press-heavy`); the latch is
  part of a real press, so `deckLatch` is silent with the recordings. The insert recording is
  scheduled so its clunk (`INSERT_HIT`) lands as the tape drops into the well. To add or recut a
  recording: cut it onset-aligned with fades, peak -1 dBFS, 32 kHz mono WAV, list it in
  `SAMPLE_FILES` and the credits (`samples.test.ts` checks both). The screen adds the latch, the
  motor, the tape swap (started with its animations in `setOff`), the last five seconds' ticks and
  time up.
- **The score reveal** plays on a `Bus` that a skip cuts; `runScoreboardAnimation` reports when
  bars grow (`grow`) and when a total climbs back to zero (`climb`).
- **Starting audio:** the context is created at launch. The native apps allow sound without a
  gesture (Capacitor: Android `setMediaPlaybackRequiresUserGesture(false)`, iOS
  `mediaTypesRequiringUserActionForPlayback = []`), so the opening jingle plays as the title
  screen shows. A browser starts suspended unless the site already has its trust: sound then begins
  at the first touch, and the jingle is skipped. iOS's audio session is `ambient`
  (`navigator.audioSession`, iOS 17+): the ring/silent switch mutes the game and the player's music
  keeps playing. The context suspends while the app is in the background.
- **Setting:** the menu's Sound row (its own row under Game Setup, above Rulebook: a speaker like
  Unity's volume icon, whose waves give way to an X while the sound is off). On by default, saved with the settings, never
  locked, not held by Morfís. Off, nothing is scheduled at all; turning it on plays the switch.
- **Cost:** a sound schedules a few nodes, plays a loaded recording, or renders a buffer on the
  main thread (a button's thock ~0.5 ms; the synthesized tape swap, the heaviest, ~3.5 ms on a PC). Keep long textures on the audio thread
  (nodes), as `reelWhirr` does.
- **Listening:** you can't hear from a terminal; render with `scripts/sfx-preview.mjs` (scenes in
  `src/audio/previews.ts`) and check levels, clipping and spectrograms, then send the WAVs to a
  person. In dev, `window.__sfxLog` lists what played (name, params, seed, time); the e2e test
  checks each part of the game made its sounds and saves the log for `--log`.
