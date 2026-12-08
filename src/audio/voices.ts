// The game's sounds, one `Voice` each (see synth.ts). An adult party game's: tactile and solid
// (knocks, clicks and clacks modelled on real plastic, wood and metal), quiet and short, with a
// few warm musical moments (the jingle, the winners). Every hit varies a little from play to play
// through the seeded `o.rand`; anything a voice needs to know about the moment comes in its params,
// and the choosing of those lives in variation.ts / index.ts.
import {
  addBurst,
  addModes,
  addScrape,
  between,
  bell,
  detune,
  hit,
  keys,
  metalModes,
  midiHz,
  noise,
  playSamples,
  samples,
  swell,
  tone,
  type Mode,
  type Out,
  type Rand,
  type Voice,
} from './synth'

const D3 = midiHz(50)
const chord = (root: number, steps: readonly number[]) => steps.map((s) => root * 2 ** (s / 12))

// ------------------------------------------------------------------------------------------
// Buttons

/**
 * A 3D button's key going down: a deep, rounded "thock", like a good mechanical key bottoming
 * out. Three cap shapes (`profile`) take turns, and every hit's resonances shift a little.
 */
const PRESS: readonly (readonly Mode[])[] = [
  [
    { f: 190, d: 0.045, a: 1, drop: 0.12 },
    { f: 470, d: 0.03, a: 0.42 },
    { f: 1150, d: 0.014, a: 0.16 },
    { f: 2600, d: 0.006, a: 0.06 },
  ],
  [
    { f: 172, d: 0.05, a: 1, drop: 0.1 },
    { f: 520, d: 0.028, a: 0.38 },
    { f: 1320, d: 0.012, a: 0.14 },
    { f: 2900, d: 0.005, a: 0.05 },
  ],
  [
    { f: 208, d: 0.04, a: 1, drop: 0.14 },
    { f: 440, d: 0.032, a: 0.45 },
    { f: 980, d: 0.016, a: 0.18 },
    { f: 2300, d: 0.007, a: 0.07 },
  ],
]
export const keyDown: Voice<{ profile: number }> = (o, t, p) => {
  hit(o, t, { modes: PRESS[p.profile % PRESS.length], noise: { a: 0.35, d: 0.006, lp: 2500, hp: 150 }, gain: 0.24, drive: 1.2, vary: 0.05, verb: 0.02 })
}

/** The key coming back up as it clicks: a lighter, crisper "tock". */
const RELEASE: readonly (readonly Mode[])[] = [
  [
    { f: 330, d: 0.035, a: 0.7 },
    { f: 820, d: 0.025, a: 0.6 },
    { f: 1750, d: 0.012, a: 0.3 },
    { f: 3600, d: 0.005, a: 0.12 },
  ],
  [
    { f: 360, d: 0.03, a: 0.65 },
    { f: 900, d: 0.022, a: 0.6 },
    { f: 1950, d: 0.011, a: 0.28 },
    { f: 4000, d: 0.004, a: 0.1 },
  ],
  [
    { f: 305, d: 0.038, a: 0.75 },
    { f: 760, d: 0.026, a: 0.55 },
    { f: 1620, d: 0.013, a: 0.32 },
    { f: 3300, d: 0.005, a: 0.12 },
  ],
]
export const keyUp: Voice<{ profile: number }> = (o, t, p) => {
  hit(o, t, { modes: RELEASE[p.profile % RELEASE.length], noise: { a: 0.4, d: 0.003, lp: 6000, hp: 1200 }, gain: 0.17, vary: 0.06, verb: 0.03 })
}

/** Tapping a button that can't be pressed: two muffled, dead knocks. */
export const denied: Voice = (o, t) => {
  const knock = (at: number, k: number, gain: number) =>
    hit(o, at, {
      modes: [
        { f: 135 * k, d: 0.05, a: 1, drop: 0.1 },
        { f: 290 * k, d: 0.035, a: 0.5 },
        { f: 600 * k, d: 0.02, a: 0.2 },
      ],
      noise: { a: 0.3, d: 0.008, lp: 900 },
      gain,
      drive: 1.3,
    })
  knock(t, 1, 0.2)
  knock(t + 0.075, 0.92, 0.14)
}

/** A flat button (menu rows, icons): a small, dry tick (`pitch` moves its resonances). */
export const tick: Voice<{ pitch?: number }> = (o, t, p) => {
  const k = (p.pitch ?? 1250) / 1250
  hit(o, t, {
    modes: [
      { f: 1250 * k, d: 0.018, a: 0.7 },
      { f: 2650 * k, d: 0.01, a: 0.45 },
      { f: 540 * k, d: 0.022, a: 0.35 },
      { f: 5100 * k, d: 0.004, a: 0.15 },
    ],
    noise: { a: 0.35, d: 0.0025, hp: 2500 },
    gain: 0.11,
    vary: 0.07,
  })
}

/** The back arrow: a breath of air pulled back, then a low tock. */
export const back: Voice = (o, t) => {
  swell(o, t, { rise: 0.025, fall: 0.07, gain: 0.03, filter: { type: 'bandpass', f: 1600, f2: 700, sweep: 0.09, q: 1.2 } })
  hit(o, t + 0.02, {
    modes: [
      { f: 280, d: 0.03, a: 0.8 },
      { f: 690, d: 0.022, a: 0.5 },
      { f: 1500, d: 0.012, a: 0.25 },
    ],
    noise: { a: 0.3, d: 0.003, hp: 800 },
    gain: 0.15,
    vary: 0.06,
  })
}

/** The side menu sliding out (`open`) or back: a swish, and a soft knock as it settles. */
export const menuSlide: Voice<{ open: boolean }> = (o, t, p) => {
  swell(o, t, {
    rise: 0.05,
    fall: 0.2,
    gain: 0.04,
    filter: p.open ? { type: 'bandpass', f: 500, f2: 2200, sweep: 0.22, q: 1.1 } : { type: 'bandpass', f: 2200, f2: 600, sweep: 0.18, q: 1.1 },
    pan: p.open ? 0.35 : 0.25,
  })
  hit(o, t + (p.open ? 0.2 : 0.13), {
    modes: [
      { f: 240, d: 0.04, a: 0.8 },
      { f: 610, d: 0.025, a: 0.4 },
    ],
    noise: { a: 0.25, d: 0.004, lp: 3000 },
    gain: 0.1,
    pan: 0.3,
  })
}

/** A setting's thumb: a flick as it hops, and a switch snapping over as it lands (lower for off). */
export const toggle: Voice<{ on: boolean; land: number }> = (o, t, p) => {
  hit(o, t, {
    modes: [
      { f: 2400, d: 0.006, a: 0.5 },
      { f: 4700, d: 0.004, a: 0.3 },
    ],
    noise: { a: 0.4, d: 0.002, hp: 3000 },
    gain: 0.07,
  })
  const k = p.on ? 1 : 0.8
  hit(o, t + p.land, {
    modes: [
      { f: 1900 * k, d: 0.014, a: 0.7 },
      { f: 3800 * k, d: 0.007, a: 0.35 },
      { f: 420 * k, d: 0.025, a: 0.5 },
    ],
    noise: { a: 0.5, d: 0.003, hp: 1500 },
    gain: 0.16,
  })
  hit(o, t + p.land + 0.018, { modes: [{ f: 2500 * k, d: 0.008, a: 0.5 }], gain: 0.06 })
}

/** A count's − / + key: a tick a shade higher as the count goes up (`value`: 1–5). */
export const step: Voice<{ value: number }> = (o, t, p) => tick(o, t, { pitch: 1050 * (1 + 0.07 * p.value) })

/** A tab or language row: click-clack. */
export const tab: Voice = (o, t) => {
  tick(o, t, { pitch: 1400 })
  tick(o, t + 0.03, { pitch: 1100 })
}

// ------------------------------------------------------------------------------------------
// Cassette deck (DM screen)
//
// A piano-key deck: pushing a key drags its lever along the chassis (a gritty scrape), it bottoms
// out on the latch with a sharp clack (plastic key, sheet metal, the chassis; the parts bounce a
// couple of times within a few ms), the head plate and pinch roller are shoved forward (a duller
// chunk) and the return spring rings for a moment. Let go, the key rises a hair and catches its
// latch (a small tic). Stop lets every latched key out: they spring up against their stops.

/** ms → samples at `sr`. */
const msAt = (sr: number, ms: number) => Math.round((ms * sr) / 1000)

/**
 * A chattering impact into `x` at sample `at`: a plastic part (`plastic`: its lowest resonance)
 * slamming onto sheet metal (`bright`: how much of it) on a chassis (`low`), bouncing twice.
 */
function clack(x: Float32Array, sr: number, r: Rand, at: number, c: { level: number; plastic: number; low: number; bright?: number }) {
  const metal = metalModes(r, 7, 1800, 9000, [0.008, 0.04], 0.32 * (c.bright ?? 1))
  const bounces: [number, number][] = [
    [0, 1],
    [between(r, 1.2, 2.2), between(r, 0.45, 0.65)],
    [between(r, 3.5, 6), between(r, 0.2, 0.35)],
  ]
  for (const [delay, k] of bounces) {
    const a = at + msAt(sr, delay)
    const lv = c.level * k
    addModes(x, sr, r, [
      { f: c.plastic, d: 0.022, a: 0.7 * lv },
      { f: c.plastic * 2.21, d: 0.014, a: 0.45 * lv },
      { f: c.plastic * 3.63, d: 0.008, a: 0.25 * lv },
    ], a, 0.08)
    addModes(x, sr, r, metal.map((m) => ({ ...m, a: m.a * lv })), a, 0.01)
    addModes(x, sr, r, [
      { f: c.low, d: 0.03, a: 0.5 * lv, drop: 0.12 },
      { f: c.low * 2.4, d: 0.02, a: 0.25 * lv },
    ], a, 0.06)
    addBurst(x, sr, r, { a: 0.9 * lv, d: 0.003, lp: 9000, hp: 500 }, a)
  }
}

/** A latch catching (or letting go): a small, bright metal tic and its pawl settling. */
function latchTic(x: Float32Array, sr: number, r: Rand, at: number, level: number) {
  for (const [delay, k] of [
    [0, 1],
    [between(r, 2, 3.2), 0.4],
  ] as const) {
    const a = at + msAt(sr, delay)
    addModes(x, sr, r, metalModes(r, 4, 3500, 8500, [0.004, 0.012], 0.35 * level * k), a, 0)
    addModes(x, sr, r, [{ f: between(r, 1700, 2100), d: 0.01, a: 0.3 * level * k }], a, 0.05)
    addBurst(x, sr, r, { a: 0.4 * level * k, d: 0.0015, hp: 3500 }, a)
  }
}

/** A coil spring's ring after a jolt (a faint, warbling zing). */
function springRing(x: Float32Array, sr: number, r: Rand, at: number, level: number, d = 0.18) {
  addModes(x, sr, r, [
    { f: between(r, 2000, 2900), d, a: 0.06 * level },
    { f: between(r, 3500, 4700), d: d * 0.7, a: 0.035 * level },
  ], at, 0, 0.006)
}

/** A deck key pushed all the way down (`heavy`: Stop, the biggest key). */
export const deckPress: Voice<{ heavy?: boolean }> = (o, t, p) => {
  const sr = o.ctx.sampleRate
  const r = o.rand
  const x = samples(o, 0.34)
  // The finger on the key top.
  addModes(x, sr, r, [
    { f: 3200, d: 0.004, a: 0.12 },
    { f: 5300, d: 0.003, a: 0.08 },
  ], 0, 0.1)
  addBurst(x, sr, r, { a: 0.15, d: 0.002, hp: 3000 })
  // The lever scraping along the chassis on its way down.
  const travel = between(r, 34, 46)
  addScrape(x, sr, r, { at: msAt(sr, 3), dur: (travel - 4) / 1000, density: 900, a: 0.12, lp: 7000, hp: 1800, shape: (u) => 0.4 + 0.6 * u })
  // Bottoming out on the latch.
  const at = msAt(sr, travel)
  clack(x, sr, r, at, { level: p.heavy ? 1.15 : 1, plastic: between(r, 1050, 1300), low: between(r, 180, 220) })
  // The head plate and pinch roller shoved forward: a duller chunk, a rattle of metal.
  const chunk = at + msAt(sr, between(r, 9, 16))
  addModes(x, sr, r, [
    { f: 300, d: 0.035, a: 0.55, drop: 0.1 },
    { f: 690, d: 0.025, a: 0.4 },
    { f: 1550, d: 0.015, a: 0.25 },
  ], chunk, 0.08)
  addBurst(x, sr, r, { a: 0.45, d: 0.006, lp: 3000, hp: 200 }, chunk)
  for (const d of [6, 13]) addModes(x, sr, r, metalModes(r, 3, 3000, 7000, [0.005, 0.012], 0.12), chunk + msAt(sr, d + r() * 3), 0)
  springRing(x, sr, r, at, 1)
  playSamples(o, t, x, { gain: 0.2, drive: 1.6, verb: 0.04 })
}

/** Let go, a key rises a hair and catches in its latch (Play, Pause, Stop). */
export const deckLatch: Voice = (o, t) => {
  const x = samples(o, 0.06)
  latchTic(x, o.ctx.sampleRate, o.rand, 0, 1)
  playSamples(o, t, x, { gain: 0.14, drive: 1.2 })
}

/** A latched key let out: the latch lets go, the key springs up against its stop, its spring rings. */
export const deckRelease: Voice = (o, t) => {
  const sr = o.ctx.sampleRate
  const r = o.rand
  const x = samples(o, 0.3)
  latchTic(x, sr, r, 0, 0.8)
  const at = msAt(sr, between(r, 7, 11))
  clack(x, sr, r, at, { level: 0.8, plastic: between(r, 1300, 1600), low: between(r, 240, 280), bright: 0.7 })
  springRing(x, sr, r, at, 1.2, 0.22)
  playSamples(o, t, x, { gain: 0.18, drive: 1.5, verb: 0.04 })
}

/** The transport running up (`on`) or winding down: a quiet little motor's whirr. */
export const motor: Voice<{ on: boolean }> = (o, t, p) => {
  tone(o, t, { f: p.on ? 90 : 150, f2: p.on ? 150 : 70, glide: p.on ? 0.15 : 0.3, a: 0.03, d: p.on ? 0.3 : 0.35, gain: 0.014 })
  swell(o, t, { rise: 0.06, fall: 0.28, gain: 0.012, filter: { type: 'bandpass', f: p.on ? 300 : 650, f2: p.on ? 650 : 250, sweep: 0.3, q: 3 } })
}

/** A cassette shell landing: a hollow plastic box's knock. */
function cassetteKnock(x: Float32Array, sr: number, r: Rand, at: number, level: number) {
  addModes(x, sr, r, [
    { f: between(r, 520, 620), d: 0.03, a: 0.7 * level },
    { f: between(r, 1250, 1450), d: 0.02, a: 0.5 * level },
    { f: between(r, 2300, 2700), d: 0.012, a: 0.35 * level },
    { f: between(r, 180, 220), d: 0.04, a: 0.4 * level, drop: 0.1 },
  ], at, 0.05)
  addBurst(x, sr, r, { a: 0.8 * level, d: 0.004, lp: 7000, hp: 300 }, at)
}

/** The reels and hubs loose inside a cassette: little plastic clicks, fewer and softer as they settle. */
function cassetteRattle(x: Float32Array, sr: number, r: Rand, at: number, count: number, level: number) {
  let a = at
  for (let i = 0; i < count; i++) {
    const lv = level * (1 - i / (count + 1)) * (0.6 + 0.4 * r())
    addModes(x, sr, r, [
      { f: between(r, 1600, 2600), d: 0.008, a: 0.5 * lv },
      { f: between(r, 3500, 5200), d: 0.005, a: 0.3 * lv },
    ], a, 0)
    addBurst(x, sr, r, { a: 0.3 * lv, d: 0.0015, hp: 2000 }, a)
    a += msAt(sr, between(r, 8, 22))
  }
}

/**
 * The reels whirring round as the counter rewinds: hiss chopped by the gears' teeth (on the
 * audio thread: a noise source through a band-pass, its level ticked by a fast square wave).
 */
function reelWhirr(o: Out, t: number, d: number) {
  const { ctx } = o
  const src = ctx.createBufferSource()
  src.buffer = o.noise
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 3600
  bp.Q.value = 1.2
  const teeth = ctx.createGain()
  teeth.gain.value = 0.5
  const lfo = ctx.createOscillator()
  lfo.type = 'square'
  lfo.frequency.setValueAtTime(30, t)
  lfo.frequency.linearRampToValueAtTime(55, t + d * 0.5)
  lfo.frequency.linearRampToValueAtTime(40, t + d)
  const depth = ctx.createGain()
  depth.gain.value = 0.45
  lfo.connect(depth).connect(teeth.gain)
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.03, t + d * 0.2)
  g.gain.setValueAtTime(0.03, t + d * 0.75)
  g.gain.linearRampToValueAtTime(0, t + d)
  src.connect(bp).connect(teeth).connect(g).connect(o.dest)
  src.start(t, o.rand())
  lfo.start(t)
  src.stop(t + d + 0.05)
  lfo.stop(t + d + 0.05)
}

/**
 * One team's tape out and the next one in, over `duration` (the swap's 0.9 s). Out: the door's
 * catch lets go and its spring throws it open (ka-CHUNK, the spring twanging), the cassette pops
 * up with its reels rattling and is dragged out across the deck. In (unless it was the last team):
 * the reels whirr as the counter rewinds, the next cassette is dragged in, drops into the well
 * with a hollow knock and a rattle, and the door clacks shut on it.
 */
export const tapeSwap: Voice<{ incoming: boolean; duration: number }> = (o, t, p) => {
  const sr = o.ctx.sampleRate
  const r = o.rand
  const d = p.duration
  const at = (s: number) => Math.round(s * sr)
  const x = samples(o, d + 0.3)
  // Eject.
  latchTic(x, sr, r, 0, 0.9)
  const open = msAt(sr, between(r, 14, 20))
  clack(x, sr, r, open, { level: 1, plastic: between(r, 800, 950), low: between(r, 150, 175), bright: 0.8 })
  addModes(x, sr, r, [
    { f: between(r, 1700, 2100), d: 0.28, a: 0.07 },
    { f: between(r, 3100, 3600), d: 0.2, a: 0.04 },
  ], open, 0, 0.01)
  // The cassette popping up, then dragged out.
  cassetteRattle(x, sr, r, open + msAt(sr, 30), 5, 0.6)
  addScrape(x, sr, r, { at: at(0.22), dur: 0.3, density: 700, a: 0.08, lp: 6000, hp: 1200, shape: (u) => Math.sin(Math.PI * u) })
  if (p.incoming) {
    reelWhirr(o, t + 0.06, d * 0.85)
    // The next one dragged in and dropped into the well.
    addScrape(x, sr, r, { at: at(0.42), dur: 0.32, density: 700, a: 0.07, lp: 6000, hp: 1200, shape: (u) => Math.sin(Math.PI * u) })
    const land = at(d)
    cassetteKnock(x, sr, r, land, 1)
    cassetteRattle(x, sr, r, land + msAt(sr, 8), 3, 0.4)
    // The door shut on it.
    clack(x, sr, r, land + msAt(sr, between(r, 45, 60)), { level: 0.65, plastic: between(r, 900, 1000), low: between(r, 160, 180), bright: 0.5 })
  }
  playSamples(o, t, x, { gain: 0.2, drive: 1.5, verb: 0.05 })
}

/** A team's time is up: the transport stops and a small bell rings three times. */
export const timeUp: Voice = (o, t) => {
  const r = o.rand
  motor(o, t, { on: false })
  for (let i = 0; i < 3; i++) bell(o, t + 0.05 + i * 0.18, { f: detune(r, midiHz(86), 4), d: 0.6, gain: 0.045 - i * 0.007, verb: 0.15 })
}

/** A clock's tick (`k` moves its pitch). */
function clockTick(o: Out, t: number, gain: number, k = 1) {
  hit(o, t, {
    modes: [
      { f: 1900 * k, d: 0.012, a: 0.6 },
      { f: 3700 * k, d: 0.006, a: 0.3 },
      { f: 900 * k, d: 0.015, a: 0.3 },
    ],
    noise: { a: 0.4, d: 0.002, hp: 2500 },
    gain,
  })
}

/** The last seconds of a turn: a clock's tick each second (`left`: 5…1), the last one firmer. */
export const countdown: Voice<{ left: number }> = (o, t, p) => clockTick(o, t, p.left === 1 ? 0.1 : 0.07, p.left === 1 ? 0.85 : 1)

// ------------------------------------------------------------------------------------------
// Drag and drop: cards on a table

/** A card on the table: a slap of the card and the knock of the table under it. */
function slap(o: Out, t: number, gain: number, k = 1) {
  hit(o, t, {
    modes: [
      { f: 165 * k, d: 0.05, a: 1, drop: 0.15 },
      { f: 410 * k, d: 0.035, a: 0.55 },
      { f: 950 * k, d: 0.02, a: 0.3 },
    ],
    noise: { a: 1.2, d: 0.025, lp: 3500, hp: 500 },
    gain,
    drive: 1.2,
    vary: 0.07,
  })
}

/** A card picked up: the soft swipe of it leaving the table. */
export const pickup: Voice = (o, t) => {
  swell(o, t, { rise: 0.01, fall: 0.05, gain: 0.03, filter: { type: 'bandpass', f: 3000, q: 0.9 } })
  tick(o, t, { pitch: 1700 })
}

/** Dragged over a new place: a soft, muted tick of its own (`note`: semitones up, higher for the first places). */
export const hover: Voice<{ note: number }> = (o, t, p) => {
  const f = 480 * 2 ** (p.note / 12)
  hit(o, t, {
    modes: [
      { f, d: 0.02, a: 0.8 },
      { f: f * 2.6, d: 0.009, a: 0.35 },
    ],
    noise: { a: 0.2, d: 0.002, hp: 1500 },
    gain: 0.06,
    vary: 0.02,
  })
}

/** A card put down in its place. */
export const drop: Voice = (o, t) => slap(o, t, 0.2)

/** Two cards trading places: one slap each. */
export const swap: Voice = (o, t) => {
  slap(o, t, 0.18)
  slap(o, t + 0.085, 0.13, 1.12)
}

/** A card going back where it came from: a swish and a lighter landing. */
export const putBack: Voice = (o, t) => {
  swell(o, t, { rise: 0.03, fall: 0.12, gain: 0.03, filter: { type: 'bandpass', f: 2200, f2: 1000, sweep: 0.14, q: 1.2 } })
  slap(o, t + 0.14, 0.1, 1.15)
}

/** A card gliding into a ballot's last slot by itself, landing. */
export const autoFill: Voice = (o, t) => slap(o, t, 0.16, 1.05)

/** Cards flying to new places (Assign Groups' Shuffle / All Solo): a riffle, then their landings. */
export const riffle: Voice<{ count: number; stagger: number; flight: number }> = (o, t, p) => {
  const r = o.rand
  const n = Math.min(p.count, 10)
  for (let i = 0; i < n; i++) {
    const at = t + i * p.stagger
    noise(o, at, { d: 0.025, gain: 0.07, filter: { type: 'bandpass', f: between(r, 2600, 4000), q: 1.6 }, pan: between(r, -0.3, 0.3) })
    slap(o, at + p.flight, 0.05, between(r, 0.95, 1.2))
  }
}

// ------------------------------------------------------------------------------------------
// Little extras

/** The topic dice: dice tumbling on the table, slowing, then settling. */
export const dice: Voice = (o, t) => {
  const r = o.rand
  const hits = 6 + Math.floor(r() * 4)
  let at = t
  let gap = between(r, 0.03, 0.04)
  for (let i = 0; i < hits; i++) {
    const level = 1 - (i / hits) * 0.6
    hit(o, at, {
      modes: [
        { f: between(r, 2200, 3600), d: 0.015, a: 0.6 },
        { f: between(r, 4500, 6500), d: 0.008, a: 0.3 },
        { f: between(r, 900, 1300), d: 0.02, a: 0.35 },
      ],
      noise: { a: 0.3, d: 0.002, hp: 1500 },
      gain: 0.07 * level,
      pan: between(r, -0.3, 0.3),
    })
    at += gap * between(r, 0.7, 1.3)
    gap *= between(r, 1.05, 1.25)
  }
}

/** A popup appearing (`open`) or going: a soft thump with a breath of air. */
export const popup: Voice<{ open: boolean }> = (o, t, p) => {
  swell(o, t, { rise: 0.03, fall: 0.1, gain: 0.02, filter: { type: 'bandpass', f: p.open ? 700 : 1800, f2: p.open ? 1800 : 700, sweep: 0.1, q: 1 } })
  hit(o, t + (p.open ? 0.06 : 0), {
    modes: [
      { f: 160, d: 0.06, a: 1, drop: 0.1 },
      { f: 420, d: 0.03, a: 0.3 },
    ],
    noise: { a: 0.2, d: 0.006, lp: 1500 },
    gain: p.open ? 0.12 : 0.08,
  })
}

/** A name added to the list. */
export const nameAdd: Voice = (o, t) => keyUp(o, t, { profile: 1 })

/** A name removed: a soft poof. */
export const poof: Voice = (o, t) => {
  noise(o, t, { a: 0.01, d: 0.18, gain: 0.07, filter: { type: 'lowpass', f: 1600, f2: 300, sweep: 0.16 }, rate: 0.7 })
}

/** Two players' sides swapped (Assign Positions): a swish both ways. */
export const sideSwap: Voice = (o, t) => {
  swell(o, t, { rise: 0.04, fall: 0.12, gain: 0.035, filter: { type: 'bandpass', f: 1200, f2: 2600, sweep: 0.12, q: 1.2 }, pan: -0.3 })
  swell(o, t + 0.08, { rise: 0.04, fall: 0.12, gain: 0.035, filter: { type: 'bandpass', f: 2600, f2: 1200, sweep: 0.12, q: 1.2 }, pan: 0.3 })
  tab(o, t + 0.17)
}

/** A corruption marked done (or not) on the DM screen: a rubber stamp. The same either way. */
export const stamp: Voice = (o, t) => {
  hit(o, t, {
    modes: [
      { f: 150, d: 0.05, a: 1, drop: 0.12 },
      { f: 360, d: 0.03, a: 0.5 },
      { f: 850, d: 0.02, a: 0.3 },
    ],
    noise: { a: 0.8, d: 0.02, lp: 2500, hp: 300 },
    gain: 0.16,
    drive: 1.2,
  })
}

/** An accusation judged: a warm, bright chord when it was right, a low buzzer when it wasn't. */
export const verdict: Voice<{ correct: boolean }> = (o, t, p) => {
  if (p.correct) {
    chord(midiHz(69), [0, 5, 9, 12]).forEach((f, i) => keys(o, t + i * 0.025, { f, d: 0.9, gain: 0.05, verb: 0.2, pan: (i - 1.5) * 0.1 }))
    bell(o, t + 0.05, { f: midiHz(93), d: 0.7, gain: 0.012, verb: 0.3 })
  } else {
    stamp(o, t)
    for (const f of [98, 103.5]) tone(o, t, { type: 'sawtooth', f, a: 0.01, d: 0.34, gain: 0.03, filter: { type: 'lowpass', f: 650 } })
  }
}

/** The accusing finger's poke. */
export const poke: Voice = (o, t) => keyDown(o, t, { profile: 2 })

/** The pack carousel settling on a pack: the card sliding into place. */
export const packSettle: Voice = (o, t) => {
  swell(o, t, { rise: 0.03, fall: 0.12, gain: 0.025, filter: { type: 'bandpass', f: 1800, f2: 900, sweep: 0.12, q: 1.2 } })
  slap(o, t + 0.09, 0.07, 1.1)
}

// ------------------------------------------------------------------------------------------
// The corruption card

/**
 * The card flipped over (`reveal`) or back: the flick of a card, and on the reveal a low,
 * secretive hum. Deliberately the same for every corruption, and for none: someone across the
 * table must not be able to hear which card a player got.
 */
export const cardFlip: Voice<{ reveal: boolean }> = (o, t, p) => {
  const r = o.rand
  noise(o, t, { d: 0.07, gain: p.reveal ? 0.09 : 0.06, filter: { type: 'bandpass', f: 1700, f2: 4600, sweep: 0.06, q: 1.3 } })
  hit(o, t + 0.1, { modes: [{ f: 2300, d: 0.008, a: 0.5 }], noise: { a: 0.4, d: 0.002, hp: 3000 }, gain: p.reveal ? 0.05 : 0.03 })
  if (!p.reveal) return
  for (const f of [D3, D3 * 1.5]) tone(o, t + 0.03, { f: detune(r, f, 6), a: 0.06, d: 0.6, gain: 0.03, filter: { type: 'lowpass', f: 700 }, verb: 0.2 })
}

// ------------------------------------------------------------------------------------------
// Scoreboard

/** A cymbal's soft splash. */
function splash(o: Out, t: number, gain: number, d = 0.45) {
  noise(o, t, { a: 0.002, d, gain: gain * 0.6, filter: { type: 'highpass', f: 5500 }, filter2: { type: 'highpass', f: 6500 }, verb: 0.2 })
}

/** A phase named in the middle of the screen: a whoosh in, then a soft drum roll for `hold` seconds. */
export const callout: Voice<{ hold: number }> = (o, t, p) => {
  const r = o.rand
  swell(o, t, { rise: 0.07, fall: 0.2, gain: 0.04, filter: { type: 'bandpass', f: 400, f2: 2800, sweep: 0.2, q: 1 } })
  let at = t + 0.12
  const end = t + p.hold - 0.03
  let i = 0
  while (at < end) {
    const u = (at - t) / p.hold
    noise(o, at, {
      d: 0.045,
      gain: (0.006 + 0.03 * u * u) * (i % 2 ? 0.8 : 1),
      filter: { type: 'bandpass', f: between(r, 1900, 2500), q: 0.9 },
      filter2: { type: 'highpass', f: 500 },
      pan: i % 2 ? 0.1 : -0.1,
    })
    at += 1 / (14 + 14 * u)
    i++
  }
}

/** The points land: a soft boom, a snap and a splash. */
export const impact: Voice<{ phase: number }> = (o, t) => {
  const r = o.rand
  tone(o, t, { type: 'triangle', f: between(r, 112, 128), f2: 42, glide: 0.18, d: 0.32, gain: 0.3 })
  noise(o, t, { d: 0.14, gain: 0.11, filter: { type: 'lowpass', f: 1300 } })
  hit(o, t, {
    modes: [
      { f: 210, d: 0.06, a: 1, drop: 0.2 },
      { f: 520, d: 0.04, a: 0.5 },
    ],
    noise: { a: 1, d: 0.012, lp: 6000, hp: 1500 },
    gain: 0.12,
    drive: 1.5,
  })
  splash(o, t, 0.035)
}

/**
 * The bars moving for `duration`: the counters tick over like a mechanical counter (`ticks`: when,
 * s from t), climbing for points coming in and sinking for a deduction, over a soft riser.
 */
export const grow: Voice<{ duration: number; ticks: readonly number[]; down: boolean }> = (o, t, p) => {
  swell(o, t, {
    rise: p.duration * 0.8,
    fall: 0.15,
    gain: 0.018,
    filter: p.down ? { type: 'bandpass', f: 2400, f2: 700, sweep: p.duration, q: 1.3 } : { type: 'bandpass', f: 700, f2: 2600, sweep: p.duration, q: 1.3 },
  })
  const n = Math.max(1, p.ticks.length - 1)
  p.ticks.forEach((at, i) => clockTick(o, t + at, 0.05, p.down ? 1.1 - 0.25 * (i / n) : 0.9 + 0.25 * (i / n)))
  if (p.down) hit(o, t, { modes: [{ f: 120, d: 0.08, a: 1, drop: 0.1 }, { f: 300, d: 0.04, a: 0.4 }], gain: 0.1 })
}

/** A total climbing back up to zero: three quick ticks. */
export const floorClimb: Voice = (o, t) => {
  for (let i = 0; i < 3; i++) clockTick(o, t + i * 0.07, 0.05, 0.95 + i * 0.1)
}

/** Tap to skip the reveal: a quick fast-forward zip. */
export const skip: Voice = (o, t) => {
  swell(o, t, { rise: 0.02, fall: 0.12, gain: 0.045, filter: { type: 'bandpass', f: 600, f2: 4200, sweep: 0.12, q: 1.4 } })
}

/**
 * The leaders crowned: a warm chord stab with a splash. At the game's end (`final`) it opens up
 * into a fuller, longer chord.
 */
export const winners: Voice<{ final: boolean }> = (o, t, p) => {
  chord(midiHz(62), [0, 4, 7, 12]).forEach((f, i) => keys(o, t + i * 0.018, { f, d: p.final ? 1.4 : 0.9, gain: 0.055, verb: 0.2, pan: (i - 1.5) * 0.12 }))
  keys(o, t, { f: D3, d: p.final ? 1.6 : 1, gain: 0.05, verb: 0.1 })
  splash(o, t, 0.03, 0.6)
  if (!p.final) return
  chord(midiHz(74), [2, 7, 9, 14]).forEach((f, i) => keys(o, t + 0.32 + i * 0.03, { f, d: 1.8, gain: 0.035, verb: 0.35, pan: (1.5 - i) * 0.15 }))
  splash(o, t + 0.32, 0.025, 1.2)
}

// ------------------------------------------------------------------------------------------
// Screen changes

/** A deep knock: something heavy landing. */
function thud(o: Out, t: number, gain: number, k = 1) {
  hit(o, t, {
    modes: [
      { f: 110 * k, d: 0.08, a: 1, drop: 0.2 },
      { f: 260 * k, d: 0.05, a: 0.5 },
      { f: 600 * k, d: 0.025, a: 0.2 },
    ],
    noise: { a: 0.5, d: 0.01, lp: 1500 },
    gain,
    drive: 1.3,
  })
}

/**
 * New game: the old screen is knocked and falls away (a deep swoosh), the title card drops in and
 * lands with a low chord, then clears as the new screen drops in. Times follow motion.ts (card in
 * at `cardIn`, out at `hold`).
 */
export const newGame: Voice<{ cardIn: number; hold: number }> = (o, t, p) => {
  thud(o, t, 0.09, 1.3)
  swell(o, t + 0.02, { rise: 0.14, fall: 0.45, gain: 0.08, filter: { type: 'bandpass', f: 2600, f2: 260, sweep: 0.55, q: 0.9 } })
  const land = t + p.cardIn + 0.16
  thud(o, land, 0.16)
  for (const f of [D3, D3 * 1.5, D3 * 2]) keys(o, land + 0.01, { f, d: 0.9, gain: 0.035, verb: 0.2 })
  swell(o, t + p.hold, { rise: 0.1, fall: 0.38, gain: 0.055, filter: { type: 'bandpass', f: 2200, f2: 300, sweep: 0.45, q: 0.9 } })
  thud(o, t + p.hold + 0.34, 0.08)
}

/** Next round: the old screen launches up (a rising whoosh), the round's card arrives with a soft chord, then clears upwards. */
export const nextRound: Voice<{ cardIn: number; hold: number; round: number }> = (o, t, p) => {
  swell(o, t + 0.04, { rise: 0.12, fall: 0.32, gain: 0.07, filter: { type: 'bandpass', f: 300, f2: 2600, sweep: 0.34, q: 0.9 } })
  const arrive = t + p.cardIn + 0.12
  // Each round's chord a step higher.
  const root = midiHz(62 + [0, 2, 4, 7, 9][Math.min(4, Math.max(0, p.round - 1))])
  for (const f of [root, root * 1.5, root * 2]) keys(o, arrive, { f, d: 0.8, gain: 0.035, verb: 0.25 })
  swell(o, t + p.hold, { rise: 0.1, fall: 0.3, gain: 0.045, filter: { type: 'bandpass', f: 400, f2: 2400, sweep: 0.32, q: 0.9 } })
}

// ------------------------------------------------------------------------------------------
// The opening jingle

/** A wooden gavel on its block. */
function gavel(o: Out, t: number, level: number) {
  hit(o, t, {
    modes: [
      { f: 420, d: 0.06, a: 1, drop: 0.08 },
      { f: 1050, d: 0.03, a: 0.5 },
      { f: 2300, d: 0.015, a: 0.25 },
      { f: 110, d: 0.05, a: 0.6 },
    ],
    noise: { a: 0.6, d: 0.01, lp: 3000 },
    gain: 0.28 * level,
    drive: 1.3,
    verb: 0.15,
  })
}

/** A gavel's knock on its own (the accuser's gavel coming down). */
export const gavelKnock: Voice = (o, t) => gavel(o, t, 0.75)

/**
 * The opening: a short rise, two knocks of the gavel (order, order) and a warm, open chord to call
 * the room to the debate. About 2 s.
 */
export const jingle: Voice = (o, t) => {
  swell(o, t, { rise: 0.38, fall: 0.05, gain: 0.022, filter: { type: 'bandpass', f: 400, f2: 2400, sweep: 0.4, q: 1.6 } })
  gavel(o, t + 0.42, 0.85)
  gavel(o, t + 0.62, 1)
  const at = t + 0.86
  thud(o, at, 0.1)
  chord(D3, [0, 7, 12, 16, 19, 26]).forEach((f, i) => keys(o, at + i * 0.012, { f, d: 1.6, gain: i ? 0.045 : 0.06, verb: 0.3, pan: (i - 2.5) * 0.08 }))
  splash(o, at, 0.025, 1)
}
