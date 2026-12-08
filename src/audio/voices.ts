// The game's sounds, one `Voice` each (see synth.ts). An adult party game's: tactile and solid
// (knocks, clicks and clacks modelled on real plastic, wood and metal), quiet and short, with a
// few warm musical moments (the jingle, the winners). Every hit varies a little from play to play
// through the seeded `o.rand`; anything a voice needs to know about the moment comes in its params,
// and the choosing of those lives in variation.ts / index.ts.
import { between, bell, detune, hit, keys, midiHz, noise, swell, tone, type Mode, type Out, type Voice } from './synth'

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

/**
 * A deck key going down, as a real piano-key deck does it: the finger meets the plastic key top
 * (a tick and the scrape of its travel), the key bottoms out and the mechanism engages
 * ("ka-CHUNK", two impacts a few ms apart) and the metal frame rings for a moment. `heavy`: Stop.
 */
export const deckPress: Voice<{ heavy?: boolean }> = (o, t, p) => {
  const r = o.rand
  hit(o, t, {
    modes: [
      { f: 2600, d: 0.008, a: 0.5 },
      { f: 4300, d: 0.005, a: 0.35 },
      { f: 1500, d: 0.01, a: 0.25 },
    ],
    noise: { a: 0.4, d: 0.003, hp: 2000 },
    gain: 0.06,
    vary: 0.08,
  })
  swell(o, t + 0.004, { rise: 0.012, fall: 0.03, gain: 0.02, filter: { type: 'bandpass', f: 2200, q: 1.5 } })
  const at = t + between(r, 0.028, 0.04)
  hit(o, at, {
    modes: [
      { f: 150, d: 0.05, a: 1, drop: 0.15 },
      { f: 330, d: 0.04, a: 0.7 },
      { f: 760, d: 0.03, a: 0.55 },
      { f: 1480, d: 0.02, a: 0.4 },
      { f: 3100, d: 0.01, a: 0.25 },
    ],
    noise: { a: 0.9, d: 0.008, lp: 5000, hp: 300 },
    gain: p.heavy ? 0.26 : 0.2,
    drive: 1.5,
    vary: 0.06,
  })
  hit(o, at + between(r, 0.01, 0.016), {
    modes: [
      { f: 520, d: 0.03, a: 0.8 },
      { f: 1150, d: 0.02, a: 0.5 },
      { f: 2500, d: 0.012, a: 0.35 },
    ],
    noise: { a: 0.6, d: 0.004, hp: 800 },
    gain: p.heavy ? 0.14 : 0.1,
    vary: 0.08,
  })
  hit(o, at, {
    modes: [
      { f: 2950, d: 0.08, a: 0.3 },
      { f: 4650, d: 0.06, a: 0.2 },
      { f: 6900, d: 0.04, a: 0.12 },
    ],
    gain: 0.025,
    vary: 0.04,
  })
}

/** Let go, a key rises a hair and catches in its latch (Play, Pause, Stop): a small metal snick. */
export const deckLatch: Voice = (o, t) => {
  hit(o, t, {
    modes: [
      { f: 5300, d: 0.006, a: 0.5 },
      { f: 7800, d: 0.004, a: 0.3 },
      { f: 1900, d: 0.01, a: 0.3 },
    ],
    noise: { a: 0.5, d: 0.002, hp: 4000 },
    gain: 0.05,
    vary: 0.05,
  })
}

/** A latched key let out: the latch lets go, the key springs up against its stop, the spring twangs faintly. */
export const deckRelease: Voice = (o, t) => {
  deckLatch(o, t)
  hit(o, t + 0.012, {
    modes: [
      { f: 1250, d: 0.025, a: 0.8 },
      { f: 2700, d: 0.015, a: 0.5 },
      { f: 480, d: 0.03, a: 0.5 },
      { f: 5200, d: 0.006, a: 0.2 },
    ],
    noise: { a: 0.7, d: 0.004, hp: 1000 },
    gain: 0.12,
    vary: 0.08,
  })
  hit(o, t + 0.012, {
    modes: [
      { f: 880, d: 0.12, a: 0.25 },
      { f: 1780, d: 0.09, a: 0.15 },
    ],
    gain: 0.025,
    vary: 0.05,
  })
}

/** The tape transport running up (`on`) or winding down: a soft, fluttering motor. */
export const motor: Voice<{ on: boolean }> = (o, t, p) => {
  const { ctx } = o
  const src = ctx.createBufferSource()
  src.buffer = o.noise
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 3.5
  bp.frequency.setValueAtTime(p.on ? 260 : 620, t)
  bp.frequency.exponentialRampToValueAtTime(p.on ? 620 : 220, t + 0.35)
  const flutter = ctx.createGain()
  flutter.gain.value = 0.6
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 16
  const depth = ctx.createGain()
  depth.gain.value = 0.4
  lfo.connect(depth).connect(flutter.gain)
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(0.03, t + (p.on ? 0.08 : 0.01))
  g.gain.setTargetAtTime(0, t + (p.on ? 0.2 : 0.05), 0.1)
  src.connect(bp).connect(flutter).connect(g).connect(o.dest)
  src.start(t, o.rand())
  lfo.start(t)
  src.stop(t + 0.7)
  lfo.stop(t + 0.7)
  tone(o, t, { type: 'sawtooth', f: p.on ? 32 : 58, f2: p.on ? 58 : 28, glide: 0.3, a: 0.04, d: 0.45, gain: 0.03, filter: { type: 'lowpass', f: 260 } })
}

/** A cassette clattering: the box's few loose parts. */
function rattle(o: Out, t: number, gain: number, count = 3) {
  const r = o.rand
  let at = t
  for (let i = 0; i < count; i++) {
    hit(o, at, {
      modes: [
        { f: between(r, 1800, 2600), d: 0.01, a: 0.6 },
        { f: between(r, 3600, 4800), d: 0.006, a: 0.3 },
      ],
      noise: { a: 0.3, d: 0.002, hp: 2000 },
      gain: gain * (1 - i / (count + 1)),
    })
    at += between(r, 0.012, 0.022)
  }
}

/**
 * One team's tape out and the next one in, over `duration` (the swap's 0.9 s): the eject lets go
 * and the cassette pops up with a clatter, it is slid away, the counter rewinds (a fast-wind whine
 * with tape hiss), the next cassette slides in and drops into the well with a clack. Without
 * `incoming` (the last team), just the tape going out.
 */
export const tapeSwap: Voice<{ incoming: boolean; duration: number }> = (o, t, p) => {
  const { ctx } = o
  hit(o, t, {
    modes: [
      { f: 170, d: 0.05, a: 0.8, drop: 0.12 },
      { f: 420, d: 0.035, a: 0.6 },
      { f: 1050, d: 0.025, a: 0.5 },
      { f: 2300, d: 0.012, a: 0.3 },
    ],
    noise: { a: 0.8, d: 0.006, lp: 5000, hp: 400 },
    gain: 0.18,
    drive: 1.3,
  })
  rattle(o, t + 0.05, 0.05, 3)
  swell(o, t + 0.2, { rise: 0.1, fall: 0.24, gain: 0.035, filter: { type: 'bandpass', f: 2000, f2: 800, sweep: 0.34, q: 1.3 }, pan: -0.35 })
  if (!p.incoming) return
  const d = p.duration
  const whine = ctx.createOscillator()
  whine.type = 'triangle'
  whine.frequency.setValueAtTime(520, t + 0.05)
  whine.frequency.exponentialRampToValueAtTime(1250, t + d * 0.6)
  whine.frequency.exponentialRampToValueAtTime(900, t + d * 0.95)
  const vib = ctx.createOscillator()
  vib.frequency.value = 9
  const vibDepth = ctx.createGain()
  vibDepth.gain.value = 18
  vib.connect(vibDepth).connect(whine.detune)
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setValueAtTime(0, t + 0.05)
  g.gain.linearRampToValueAtTime(0.012, t + 0.2)
  g.gain.setValueAtTime(0.012, t + d * 0.8)
  g.gain.linearRampToValueAtTime(0, t + d * 0.97)
  whine.connect(g).connect(o.dest)
  for (const n of [whine, vib]) {
    n.start(t)
    n.stop(t + d + 0.05)
  }
  swell(o, t + 0.08, { rise: 0.2, fall: d * 0.6, gain: 0.012, filter: { type: 'highpass', f: 4000 } })
  swell(o, t + 0.36, { rise: 0.14, fall: 0.22, gain: 0.03, filter: { type: 'bandpass', f: 800, f2: 2000, sweep: 0.34, q: 1.3 }, pan: 0.35 })
  const land = t + d
  hit(o, land, {
    modes: [
      { f: 160, d: 0.05, a: 0.9, drop: 0.12 },
      { f: 380, d: 0.035, a: 0.7 },
      { f: 900, d: 0.025, a: 0.55 },
      { f: 1900, d: 0.015, a: 0.4 },
      { f: 3400, d: 0.008, a: 0.2 },
    ],
    noise: { a: 0.9, d: 0.007, lp: 6000, hp: 300 },
    gain: 0.2,
    drive: 1.4,
  })
  rattle(o, land + 0.018, 0.04, 2)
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
