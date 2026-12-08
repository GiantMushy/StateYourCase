// The game's sounds, one `Voice` each (see synth.ts). They are quiet and short, in D major
// pentatonic, and vary from play to play through the seeded `o.rand`. Anything a voice needs to
// know about the moment (which note a button is on, how long a bar grows) comes in its params;
// the choosing of those lives in variation.ts / index.ts.
import { PENTATONIC, between, bell, chance, detune, mallet, midiHz, noise, pick, swell, tone, type Out, type Voice } from './synth'

const note = (i: number) => midiHz(PENTATONIC[Math.max(0, Math.min(PENTATONIC.length - 1, i))])

// ------------------------------------------------------------------------------------------
// Buttons

/**
 * The 3D button going down: a soft, dark "bmp" that sinks in pitch, an octave under the "bloop"
 * its release will make (`note`: a PENTATONIC index).
 */
export const bubblePress: Voice<{ note: number }> = (o, t, p) => {
  const r = o.rand
  const f = detune(r, note(p.note) / 2, 10)
  tone(o, t, { f: f * 1.18, f2: f * between(r, 0.82, 0.9), glide: between(r, 0.03, 0.045), d: between(r, 0.07, 0.09), gain: 0.15, filter: { type: 'lowpass', f: 1500 }, pan: between(r, -0.08, 0.08), verb: 0.04 })
  noise(o, t, { d: 0.01, gain: 0.018, filter: { type: 'bandpass', f: between(r, 1400, 2200), q: 1.4 } })
}

/** Which bubble a release makes. */
export type BubbleKind = 'bloop' | 'plink' | 'pop'

/**
 * The 3D button coming back up (the click): a bubble rising to the surface. Three kinds — a round
 * "bloop", a water-drop "plink" and a short "pop" — each with its own random rise, length and
 * colour, and now and then a little second bubble after it.
 */
export const bubbleRelease: Voice<{ note: number; kind: BubbleKind }> = (o, t, p) => {
  const r = o.rand
  const f = detune(r, note(p.note), 12)
  const pan = between(r, -0.12, 0.12)
  if (p.kind === 'plink') {
    // A drop: a quick dip, then the rise.
    const osc = o.ctx.createOscillator()
    osc.frequency.setValueAtTime(f * 1.45, t)
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.012)
    osc.frequency.exponentialRampToValueAtTime(f * between(r, 1.6, 1.9), t + between(r, 0.05, 0.07))
    const g = o.ctx.createGain()
    g.gain.value = 0
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.19, t + 0.003)
    g.gain.setTargetAtTime(0, t + 0.003, between(r, 0.1, 0.13) / 6.9)
    const lp = o.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 4200
    osc.connect(g).connect(lp).connect(o.dest)
    if (o.verb) {
      const send = o.ctx.createGain()
      send.gain.value = 0.07
      lp.connect(send).connect(o.verb)
    }
    osc.start(t)
    osc.stop(t + 0.2)
  } else if (p.kind === 'pop') {
    tone(o, t, { f: f * 1.1, f2: f * between(r, 2.4, 2.9), glide: between(r, 0.02, 0.03), d: between(r, 0.05, 0.065), gain: 0.17, pan, verb: 0.08, filter: { type: 'lowpass', f: 5000 } })
    noise(o, t, { d: 0.008, gain: 0.05, filter: { type: 'bandpass', f: between(r, 2600, 3600), q: 1.2 }, pan })
  } else {
    tone(o, t, { f, f2: f * between(r, 1.75, 2.3), glide: between(r, 0.045, 0.07), d: between(r, 0.1, 0.14), gain: 0.2, pan, verb: 0.07, filter: { type: 'lowpass', f: 4500 } })
    // A breath of the second harmonic for body.
    tone(o, t, { type: 'triangle', f: f * 2, f2: f * 4, glide: 0.06, d: 0.05, gain: 0.018, pan })
  }
  // Now and then a small bubble follows the big one.
  if (chance(r, 0.28)) {
    const f2 = f * pick(r, [1.5, 2, 2.25])
    tone(o, t + between(r, 0.045, 0.08), { f: f2, f2: f2 * 1.8, glide: 0.035, d: 0.06, gain: 0.07, pan: -pan, verb: 0.12 })
  }
}

/** Tapping a button that can't be pressed: a muffled "nuh-uh". */
export const denied: Voice = (o, t) => {
  const r = o.rand
  const f = between(r, 190, 205)
  tone(o, t, { type: 'triangle', f, f2: f * 0.86, glide: 0.08, d: 0.11, gain: 0.11, filter: { type: 'lowpass', f: 800 } })
  tone(o, t + 0.09, { type: 'triangle', f: f * 0.84, f2: f * 0.74, glide: 0.09, d: 0.13, gain: 0.09, filter: { type: 'lowpass', f: 700 } })
}

/** A light tap for flat buttons (menu rows, icons): a small wooden tick. */
export const tick: Voice<{ pitch?: number }> = (o, t, p) => {
  const r = o.rand
  const f = p.pitch ?? between(r, 1700, 2300)
  mallet(o, t, { f, d: between(r, 0.03, 0.045), gain: 0.07, verb: 0.03, kind: 'wood' })
  noise(o, t, { d: 0.005, gain: 0.025, filter: { type: 'highpass', f: 3000 } })
}

/** The back arrow: a bubble in reverse, sinking. */
export const back: Voice = (o, t) => {
  const r = o.rand
  const f = between(r, 420, 500)
  tone(o, t, { f: f * 1.8, f2: f, glide: between(r, 0.06, 0.08), d: 0.12, gain: 0.15, filter: { type: 'lowpass', f: 2500 }, verb: 0.08 })
  noise(o, t, { d: 0.008, gain: 0.02, filter: { type: 'bandpass', f: 2000, q: 1.5 } })
}

/** The side menu sliding out (`open`) or back: a short swish with a soft tock as it settles. */
export const menuSlide: Voice<{ open: boolean }> = (o, t, p) => {
  const r = o.rand
  swell(o, t, {
    rise: 0.05,
    fall: 0.2,
    gain: 0.045,
    filter: p.open ? { type: 'bandpass', f: 500, f2: 2400, sweep: 0.22, q: 1.1 } : { type: 'bandpass', f: 2400, f2: 600, sweep: 0.18, q: 1.1 },
    pan: p.open ? 0.35 : 0.25,
  })
  mallet(o, t + (p.open ? 0.2 : 0.13), { f: p.open ? between(r, 680, 720) : between(r, 520, 560), d: 0.06, gain: 0.04, pan: 0.3 })
}

/** A setting's thumb: a flick as it hops, and a two-note tock as it lands, up for on, down for off. */
export const toggle: Voice<{ on: boolean; land: number }> = (o, t, p) => {
  const r = o.rand
  noise(o, t, { d: 0.03, gain: 0.035, filter: { type: 'bandpass', f: 2600, f2: 5200, sweep: 0.03, q: 1.3 } })
  const [a, b] = p.on ? [note(8), note(10)] : [note(8), note(5)]
  mallet(o, t + p.land, { f: detune(r, a, 8), d: 0.09, gain: 0.07, verb: 0.08 })
  mallet(o, t + p.land + 0.065, { f: detune(r, b, 8), d: 0.13, gain: 0.07, verb: 0.08 })
}

/** A count's − / + key: a tick that climbs with the value. */
export const step: Voice<{ note: number }> = (o, t, p) => {
  mallet(o, t, { f: note(p.note), d: 0.08, gain: 0.07, verb: 0.06 })
}

/** A tab or language row: click-clack. */
export const tab: Voice = (o, t) => {
  const r = o.rand
  noise(o, t, { d: 0.005, gain: 0.07, filter: { type: 'bandpass', f: between(r, 2300, 2800), q: 1.5 } })
  mallet(o, t, { f: between(r, 1250, 1450), d: 0.035, gain: 0.05, kind: 'wood' })
  noise(o, t + between(r, 0.028, 0.038), { d: 0.004, gain: 0.035, filter: { type: 'bandpass', f: 3200, q: 1.5 } })
}

// ------------------------------------------------------------------------------------------
// Cassette deck (DM screen)

/**
 * A deck key going down: the contact click, the plastic clack of the key's body, the thunk of the
 * mechanism, and the tick of the key reaching the end of its travel. `heavy`: Stop.
 */
export const deckPress: Voice<{ heavy?: boolean }> = (o, t, p) => {
  const r = o.rand
  noise(o, t, { d: 0.005, gain: 0.2, filter: { type: 'bandpass', f: between(r, 3000, 4200), q: 1.4 } })
  noise(o, t + 0.001, { d: between(r, 0.035, 0.05), gain: p.heavy ? 0.16 : 0.12, filter: { type: 'bandpass', f: between(r, 850, 1250), q: 5 } })
  tone(o, t, { type: 'triangle', f: between(r, 105, 130), f2: 68, glide: 0.04, d: 0.08, gain: p.heavy ? 0.3 : 0.22, filter: { type: 'lowpass', f: 900 } })
  noise(o, t + between(r, 0.02, 0.032), { d: 0.004, gain: 0.1, filter: { type: 'bandpass', f: between(r, 2000, 2500), q: 2 } })
}

/** A key catching in its latch (Play, Pause): a small metallic snick. */
export const deckLatch: Voice = (o, t) => {
  const r = o.rand
  const f = between(r, 2900, 3400)
  tone(o, t, { f, d: 0.03, gain: 0.025 })
  tone(o, t, { f: f * 1.52, d: 0.02, gain: 0.015 })
  noise(o, t, { d: 0.003, gain: 0.07, filter: { type: 'highpass', f: 5000 } })
}

/** A latched key springing back up: a click, a faint spring and a light thunk. */
export const deckRelease: Voice = (o, t) => {
  const r = o.rand
  noise(o, t, { d: 0.004, gain: 0.11, filter: { type: 'bandpass', f: between(r, 2600, 3100), q: 1.6 } })
  tone(o, t, { f: between(r, 2100, 2400), f2: 1700, glide: 0.06, d: 0.07, gain: 0.012, vibrato: [70, 60] })
  tone(o, t + 0.006, { type: 'triangle', f: between(r, 150, 175), f2: 115, glide: 0.03, d: 0.05, gain: 0.09, filter: { type: 'lowpass', f: 900 } })
  noise(o, t + 0.004, { d: 0.025, gain: 0.05, filter: { type: 'bandpass', f: between(r, 1000, 1300), q: 4 } })
}

/** The tape transport starting (`on`) or winding down: a little motor whirr. */
export const motor: Voice<{ on: boolean }> = (o, t, p) => {
  const [a, b] = p.on ? [38, 92] : [92, 34]
  tone(o, t, { type: 'sawtooth', f: a, f2: b, glide: p.on ? 0.3 : 0.38, a: p.on ? 0.06 : 0.005, d: p.on ? 0.42 : 0.42, gain: 0.045, filter: { type: 'lowpass', f: p.on ? 300 : 900, f2: p.on ? 900 : 260, sweep: 0.35 } })
  tone(o, t, { f: a * 5.2, f2: b * 5.2, glide: 0.32, a: p.on ? 0.08 : 0.005, d: 0.38, gain: 0.01 })
}

/**
 * One group's tape out and the next one in, over `duration` (the swap's 0.9 s): the eject, the
 * tape swished away, the counter rewinding (fast-wind chatter), the next tape swished in and its
 * clack as it drops into the well. Without `incoming` (the last group), just the tape going out.
 */
export const tapeSwap: Voice<{ incoming: boolean; duration: number }> = (o, t, p) => {
  const r = o.rand
  const { ctx } = o
  // Eject: the spring lets go and the tape pops up.
  noise(o, t, { d: 0.005, gain: 0.12, filter: { type: 'bandpass', f: 2800, q: 1.5 } })
  tone(o, t, { type: 'triangle', f: between(r, 140, 160), f2: 92, glide: 0.05, d: 0.09, gain: 0.18, filter: { type: 'lowpass', f: 900 } })
  noise(o, t + 0.01, { d: 0.06, gain: 0.08, filter: { type: 'bandpass', f: between(r, 950, 1150), q: 4 } })
  tone(o, t + 0.01, { f: 520, f2: 900, glide: 0.06, d: 0.08, gain: 0.03, verb: 0.05 })
  // Pulled away to the left.
  swell(o, t + 0.2, { rise: 0.1, fall: 0.26, gain: 0.05, filter: { type: 'bandpass', f: 2300, f2: 650, sweep: 0.34, q: 1.1 }, pan: -0.35 })
  if (!p.incoming) return
  // The counter rewinding: a whining, chattering fast-wind.
  const d = p.duration
  const osc = ctx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(260, t + 0.05)
  osc.frequency.exponentialRampToValueAtTime(820, t + d * 0.55)
  osc.frequency.exponentialRampToValueAtTime(560, t + d * 0.95)
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1400
  bp.Q.value = 1.6
  const trem = ctx.createGain()
  trem.gain.value = 0.5
  const lfo = ctx.createOscillator()
  lfo.frequency.setValueAtTime(18, t)
  lfo.frequency.linearRampToValueAtTime(34, t + d * 0.6)
  const lfoDepth = ctx.createGain()
  lfoDepth.gain.value = 0.45
  lfo.connect(lfoDepth).connect(trem.gain)
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setValueAtTime(0, t + 0.05)
  g.gain.linearRampToValueAtTime(0.022, t + 0.2)
  g.gain.setValueAtTime(0.022, t + d * 0.8)
  g.gain.linearRampToValueAtTime(0, t + d * 0.97)
  osc.connect(bp).connect(trem).connect(g).connect(o.dest)
  for (const n of [osc, lfo]) {
    n.start(t)
    n.stop(t + d + 0.05)
  }
  // Slid in from the right, held over the well…
  swell(o, t + 0.36, { rise: 0.14, fall: 0.24, gain: 0.045, filter: { type: 'bandpass', f: 700, f2: 2200, sweep: 0.34, q: 1.1 }, pan: 0.35 })
  // …and dropped into it.
  const land = t + d
  noise(o, land, { d: between(r, 0.045, 0.06), gain: 0.16, filter: { type: 'bandpass', f: between(r, 850, 1050), q: 4 } })
  tone(o, land, { type: 'triangle', f: between(r, 118, 132), f2: 72, glide: 0.05, d: 0.1, gain: 0.26, filter: { type: 'lowpass', f: 900 } })
  noise(o, land + 0.016, { d: 0.004, gain: 0.07, filter: { type: 'bandpass', f: 2500, q: 2 } })
  noise(o, land + 0.034, { d: 0.004, gain: 0.04, filter: { type: 'bandpass', f: 2900, q: 2 } })
}

/** A team's time is up: the motor stops and a small bell rings three times. */
export const timeUp: Voice = (o, t) => {
  const r = o.rand
  motor(o, t, { on: false })
  noise(o, t, { d: 0.2, gain: 0.05, filter: { type: 'bandpass', f: 620, q: 2.5 } })
  for (let i = 0; i < 3; i++) bell(o, t + 0.05 + i * 0.17, { f: detune(r, note(10), 4), d: 0.55, gain: 0.05 - i * 0.008, verb: 0.15 })
}

/** The last seconds of a turn: soft woodblock ticks, a step higher each second (`left`: 5…1). */
export const countdown: Voice<{ left: number }> = (o, t, p) => {
  mallet(o, t, { f: note(10 - p.left), d: 0.06, gain: p.left === 1 ? 0.07 : 0.05, kind: 'wood' })
}

// ------------------------------------------------------------------------------------------
// Drag and drop

/** A card picked up: a small lift. */
export const pickup: Voice = (o, t) => {
  const r = o.rand
  const f = between(r, 500, 560)
  tone(o, t, { f, f2: f * 1.55, glide: 0.05, d: 0.08, gain: 0.08, filter: { type: 'lowpass', f: 2500 } })
  noise(o, t, { d: 0.035, gain: 0.018, filter: { type: 'highpass', f: 2500 } })
}

/** Dragged over a new place: a soft tick on its own note (`note`: a PENTATONIC index). */
export const hover: Voice<{ note: number }> = (o, t, p) => {
  mallet(o, t, { f: detune(o.rand, note(p.note), 5), d: 0.06, gain: 0.055, verb: 0.05 })
}

/** A card dropped in place: a plop and a soft landing. */
export const drop: Voice<{ note: number }> = (o, t, p) => {
  const r = o.rand
  const f = detune(r, note(p.note) / 2, 10)
  tone(o, t, { f: f * 0.9, f2: f * between(r, 1.8, 2.2), glide: between(r, 0.05, 0.07), d: 0.14, gain: 0.2, filter: { type: 'lowpass', f: 2600 }, verb: 0.1 })
  tone(o, t, { type: 'triangle', f: 130, f2: 70, glide: 0.04, d: 0.07, gain: 0.13, filter: { type: 'lowpass', f: 900 } })
  noise(o, t, { d: 0.012, gain: 0.03, filter: { type: 'bandpass', f: 1500, q: 1.4 } })
}

/** Two cards trading places: a plop each way. */
export const swap: Voice<{ note: number }> = (o, t, p) => {
  drop(o, t, p)
  drop(o, t + 0.085, { note: p.note + 2 })
}

/** A card going back where it came from: a falling whoop and a light landing. */
export const putBack: Voice = (o, t) => {
  const r = o.rand
  const f = between(r, 700, 800)
  tone(o, t, { f, f2: f / 2, glide: 0.14, d: 0.17, gain: 0.08, filter: { type: 'lowpass', f: 1800 } })
  tick(o, t + 0.16, { pitch: between(r, 1300, 1500) })
}

/** A card gliding into a ballot's last slot by itself: a little chime as it lands. */
export const autoFill: Voice<{ note: number }> = (o, t, p) => {
  mallet(o, t, { f: note(p.note + 3), d: 0.35, gain: 0.05, verb: 0.2, kind: 'glass' })
  drop(o, t, p)
}

/** Cards flying to new places (Assign Groups' Shuffle / All Solo): a riffle, then their landings. */
export const riffle: Voice<{ count: number; stagger: number; flight: number }> = (o, t, p) => {
  const r = o.rand
  const n = Math.min(p.count, 10)
  for (let i = 0; i < n; i++) {
    const at = t + i * p.stagger
    noise(o, at, { d: 0.025, gain: 0.07, filter: { type: 'bandpass', f: between(r, 2600, 4000), q: 1.6 }, pan: between(r, -0.3, 0.3) })
    mallet(o, at + p.flight, { f: note(5 + (i % 6)), d: 0.06, gain: 0.05, pan: between(r, -0.2, 0.2) })
  }
}

// ------------------------------------------------------------------------------------------
// Little extras

/** The topic dice: a handful of tumbling clicks that slow down, then settle. */
export const dice: Voice = (o, t) => {
  const r = o.rand
  const hits = 6 + Math.floor(r() * 4)
  let at = t
  let gap = between(r, 0.025, 0.035)
  for (let i = 0; i < hits; i++) {
    const level = 1 - (i / hits) * 0.6
    mallet(o, at, { f: between(r, 1900, 3600), d: 0.025, gain: 0.07 * level, pan: between(r, -0.3, 0.3), kind: 'plastic' })
    noise(o, at, { d: 0.02, gain: 0.03 * level, filter: { type: 'bandpass', f: between(r, 600, 900), q: 3 } })
    at += gap * between(r, 0.7, 1.3)
    gap *= between(r, 1.05, 1.25)
  }
}

/** A popup appearing (`open`) or going: a bubble up, or down. */
export const popup: Voice<{ open: boolean }> = (o, t, p) => {
  const r = o.rand
  const f = detune(r, note(p.open ? 7 : 8), 8)
  tone(o, t, { f: p.open ? f : f * 1.6, f2: p.open ? f * 1.7 : f, glide: 0.07, d: 0.12, gain: 0.1, verb: 0.15, filter: { type: 'lowpass', f: 4000 } })
  swell(o, t, { rise: 0.03, fall: 0.1, gain: 0.02, filter: { type: 'bandpass', f: p.open ? 900 : 2200, f2: p.open ? 2200 : 900, sweep: 0.1, q: 1 } })
}

/** A name added to the list: a bright pop. */
export const nameAdd: Voice<{ note: number }> = (o, t, p) => bubbleRelease(o, t, { note: p.note + 2, kind: 'pop' })

/** A name removed: a soft poof. */
export const poof: Voice = (o, t) => {
  const r = o.rand
  noise(o, t, { a: 0.01, d: 0.18, gain: 0.07, filter: { type: 'lowpass', f: 1600, f2: 300, sweep: 0.16 }, rate: 0.7 })
  tone(o, t, { f: between(r, 480, 540), f2: 240, glide: 0.1, d: 0.11, gain: 0.05 })
}

/** Two players' sides swapped (Assign Positions): a swish both ways. */
export const sideSwap: Voice = (o, t) => {
  swell(o, t, { rise: 0.04, fall: 0.12, gain: 0.04, filter: { type: 'bandpass', f: 1200, f2: 2600, sweep: 0.12, q: 1.2 }, pan: -0.3 })
  swell(o, t + 0.08, { rise: 0.04, fall: 0.12, gain: 0.04, filter: { type: 'bandpass', f: 2600, f2: 1200, sweep: 0.12, q: 1.2 }, pan: 0.3 })
  tab(o, t + 0.17)
}

/** A corruption marked done (or not) on the DM screen: a stamp. The same either way. */
export const stamp: Voice = (o, t) => {
  const r = o.rand
  tone(o, t, { type: 'triangle', f: between(r, 150, 170), f2: 90, glide: 0.04, d: 0.07, gain: 0.12, filter: { type: 'lowpass', f: 900 } })
  noise(o, t, { d: 0.03, gain: 0.06, filter: { type: 'bandpass', f: between(r, 800, 1000), q: 2.5 } })
  tick(o, t + 0.01, {})
}

/** An accusation judged: a bright chime when it was right, a soft "bwomp" when it wasn't. */
export const verdict: Voice<{ correct: boolean }> = (o, t, p) => {
  const r = o.rand
  if (p.correct) {
    ;[10, 12, 13].forEach((i, k) => mallet(o, t + k * 0.06, { f: detune(r, note(i), 4), d: 0.35, gain: 0.09, verb: 0.2 }))
    bell(o, t + 0.12, { f: note(15) / 2, d: 0.8, gain: 0.025, verb: 0.3 })
  } else {
    tone(o, t, { type: 'triangle', f: 233, f2: 207, glide: 0.12, d: 0.18, gain: 0.1, filter: { type: 'lowpass', f: 900 }, vibrato: [7, 25] })
    tone(o, t + 0.17, { type: 'triangle', f: 196, f2: 165, glide: 0.2, d: 0.3, gain: 0.09, filter: { type: 'lowpass', f: 800 }, vibrato: [6, 35] })
  }
}

/** The accusing finger's poke. */
export const poke: Voice = (o, t) => bubbleRelease(o, t, { note: 5, kind: 'pop' })

/** The pack carousel settling on a pack: a card sliding into place. */
export const packSettle: Voice = (o, t) => {
  swell(o, t, { rise: 0.03, fall: 0.12, gain: 0.025, filter: { type: 'bandpass', f: 1800, f2: 900, sweep: 0.12, q: 1.2 } })
  tick(o, t + 0.09, { pitch: 1500 })
}

// ------------------------------------------------------------------------------------------
// The corruption card

/**
 * The card flipped over (`reveal`) or back. Deliberately the same for every corruption, and for
 * none: someone across the table must not be able to hear which card a player got.
 */
export const cardFlip: Voice<{ reveal: boolean }> = (o, t, p) => {
  const r = o.rand
  noise(o, t, { d: 0.07, gain: p.reveal ? 0.09 : 0.06, filter: { type: 'bandpass', f: 1700, f2: 4600, sweep: 0.06, q: 1.3 } })
  noise(o, t + 0.1, { d: 0.006, gain: p.reveal ? 0.04 : 0.025, filter: { type: 'highpass', f: 3000 } })
  if (!p.reveal) return
  // A hushed, secretive glimmer.
  for (const f of [note(0), note(3)]) tone(o, t + 0.03, { f: detune(r, f, 6), a: 0.04, d: 0.5, gain: 0.022, filter: { type: 'lowpass', f: 900 }, verb: 0.2 })
  mallet(o, t + 0.09, { f: note(12), d: 0.45, gain: 0.02, verb: 0.35, kind: 'glass' })
}

// ------------------------------------------------------------------------------------------
// Scoreboard

/** A phase named in the middle of the screen: a whoosh in, then a soft drum roll for `hold` seconds. */
export const callout: Voice<{ hold: number }> = (o, t, p) => {
  const r = o.rand
  swell(o, t, { rise: 0.07, fall: 0.2, gain: 0.045, filter: { type: 'bandpass', f: 400, f2: 2800, sweep: 0.2, q: 1 } })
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

/** The points land: a soft boom, a snap, and a sparkle that climbs with each phase (`phase`: 0…). */
export const impact: Voice<{ phase: number }> = (o, t, p) => {
  const r = o.rand
  tone(o, t, { type: 'triangle', f: between(r, 112, 128), f2: 42, glide: 0.18, d: 0.32, gain: 0.3 })
  noise(o, t, { d: 0.14, gain: 0.11, filter: { type: 'lowpass', f: 1300 } })
  noise(o, t, { d: 0.05, gain: 0.03, filter: { type: 'bandpass', f: 5000, q: 1 } })
  const base = 9 + (p.phase % 5)
  mallet(o, t + 0.02, { f: note(base), d: 0.5, gain: 0.04, verb: 0.3, kind: 'glass' })
  mallet(o, t + 0.07, { f: note(base + 2), d: 0.5, gain: 0.03, verb: 0.3, kind: 'glass' })
}

/**
 * The bars moving for `duration`: points coming in rise with a "fwee" and climbing ticks; a
 * deduction slides down with a wobbly "wah". `ticks`: when each counter tick falls (s from t).
 */
export const grow: Voice<{ duration: number; ticks: readonly number[]; down: boolean }> = (o, t, p) => {
  const r = o.rand
  if (!p.down) {
    tone(o, t, { f: 300, f2: between(r, 1050, 1200), glide: p.duration * 0.8, a: 0.02, d: p.duration * 1.1, gain: 0.04, filter: { type: 'lowpass', f: 3000 } })
  } else {
    tone(o, t, { type: 'triangle', f: 520, f2: 210, glide: p.duration, a: 0.02, d: p.duration * 1.25, gain: 0.05, filter: { type: 'lowpass', f: 1500 }, vibrato: [6, 30] })
  }
  p.ticks.forEach((at, i) => {
    const k = p.down ? 12 - i : 6 + i
    mallet(o, t + at, { f: note(k), d: 0.035, gain: 0.032, pan: between(r, -0.15, 0.15) })
  })
}

/** A total climbing back up to zero: a small boing. */
export const floorClimb: Voice = (o, t) => {
  tone(o, t, { f: 220, f2: 440, glide: 0.18, d: 0.26, gain: 0.06, vibrato: [11, 40], verb: 0.1 })
}

/** Tap to skip the reveal: a quick fast-forward zip. */
export const skip: Voice = (o, t) => {
  swell(o, t, { rise: 0.02, fall: 0.12, gain: 0.05, filter: { type: 'bandpass', f: 600, f2: 4200, sweep: 0.12, q: 1.4 } })
  tone(o, t, { f: 400, f2: 1600, glide: 0.1, d: 0.12, gain: 0.03 })
}

/** The leaders crowned: a quick marimba arpeggio; at the game's end (`final`) a chord and confetti too. */
export const winners: Voice<{ final: boolean }> = (o, t, p) => {
  const r = o.rand
  ;[5, 7, 8, 10].forEach((i, k) => mallet(o, t + k * 0.075, { f: note(i), d: 0.45, gain: 0.11, verb: 0.2, pan: (k - 1.5) * 0.08 }))
  if (!p.final) return
  for (const i of [10, 12, 13]) bell(o, t + 0.32, { f: note(i), d: 1.4, gain: 0.025, verb: 0.35 })
  for (let k = 0; k < 12; k++) {
    mallet(o, t + 0.35 + r() * 0.9, { f: note(10 + Math.floor(r() * 6)), d: 0.15, gain: between(r, 0.012, 0.03), pan: between(r, -0.5, 0.5), verb: 0.3, kind: 'glass' })
  }
}

// ------------------------------------------------------------------------------------------
// Screen changes

/**
 * New game: the old screen is knocked up and falls away (a deep swoosh), the title card drops in
 * and bounces, then clears as the new screen drops in. Times follow motion.ts (card in at 0.36 s,
 * out at 1 s).
 */
export const newGame: Voice<{ cardIn: number; hold: number }> = (o, t, p) => {
  const r = o.rand
  tone(o, t, { type: 'triangle', f: 150, f2: 92, glide: 0.05, d: 0.08, gain: 0.1, filter: { type: 'lowpass', f: 900 } })
  swell(o, t + 0.02, { rise: 0.14, fall: 0.45, gain: 0.09, filter: { type: 'bandpass', f: 2600, f2: 260, sweep: 0.55, q: 0.9 } })
  const land = t + p.cardIn + 0.16
  tone(o, land, { type: 'triangle', f: 110, f2: 58, glide: 0.06, d: 0.13, gain: 0.16, filter: { type: 'lowpass', f: 900 } })
  tone(o, land + 0.11, { type: 'triangle', f: 95, f2: 60, glide: 0.04, d: 0.08, gain: 0.05, filter: { type: 'lowpass', f: 900 } })
  mallet(o, land + 0.02, { f: note(5), d: 0.35, gain: 0.06, verb: 0.2 })
  mallet(o, land + 0.1, { f: note(8), d: 0.45, gain: 0.06, verb: 0.2 })
  swell(o, t + p.hold, { rise: 0.1, fall: 0.38, gain: 0.06, filter: { type: 'bandpass', f: 2200, f2: 300, sweep: 0.45, q: 0.9 } })
  tone(o, t + p.hold + 0.34, { type: 'triangle', f: between(r, 100, 115), f2: 60, glide: 0.05, d: 0.1, gain: 0.08, filter: { type: 'lowpass', f: 900 } })
}

/**
 * Next round: the old screen crouches and launches up (a rising whoosh), the round's card rises
 * in with a ding, then clears upwards as the new screen follows.
 */
export const nextRound: Voice<{ cardIn: number; hold: number; round: number }> = (o, t, p) => {
  swell(o, t + 0.04, { rise: 0.12, fall: 0.32, gain: 0.08, filter: { type: 'bandpass', f: 300, f2: 2600, sweep: 0.34, q: 0.9 } })
  const arrive = t + p.cardIn + 0.12
  bell(o, arrive, { f: note(7 + Math.min(p.round, 5)), d: 0.9, gain: 0.03, verb: 0.3 })
  mallet(o, arrive, { f: note(5 + Math.min(p.round, 5)), d: 0.35, gain: 0.06, verb: 0.15 })
  swell(o, t + p.hold, { rise: 0.1, fall: 0.3, gain: 0.05, filter: { type: 'bandpass', f: 400, f2: 2400, sweep: 0.32, q: 0.9 } })
}

// ------------------------------------------------------------------------------------------
// The opening jingle

/**
 * "State · your · Case!": three marimba notes climbing to a fourth that rings, a bubble on top,
 * then a gavel's two knocks. About 1.6 s.
 */
export const jingle: Voice = (o, t) => {
  const steps: [number, number, number][] = [
    // [time, PENTATONIC index, level]
    [0, 3, 0.13],
    [0.14, 5, 0.13],
    [0.28, 7, 0.14],
    [0.42, 8, 0.16],
  ]
  for (const [at, i, g] of steps) {
    mallet(o, t + at, { f: note(i), d: at < 0.4 ? 0.3 : 0.7, gain: g, verb: 0.2 })
  }
  bubbleRelease(o, t + 0.44, { note: 10, kind: 'bloop' })
  for (const i of [10, 12, 13]) bell(o, t + 0.42, { f: note(i), d: 1.2, gain: 0.014, verb: 0.4 })
  // The gavel: order, order.
  for (const at of [0.74, 0.92]) gavel(o, t + at, at > 0.8 ? 1 : 0.85)
}

/** A wooden gavel on its block. */
function gavel(o: Out, t: number, level: number) {
  const r = o.rand
  tone(o, t, { f: between(r, 330, 350), f2: 290, glide: 0.03, d: 0.09, gain: 0.17 * level })
  noise(o, t, { d: 0.045, gain: 0.14 * level, filter: { type: 'bandpass', f: between(r, 1100, 1300), q: 3 } })
  tone(o, t, { type: 'triangle', f: 95, f2: 60, glide: 0.04, d: 0.07, gain: 0.14 * level, filter: { type: 'lowpass', f: 900 } })
  noise(o, t, { d: 0.004, gain: 0.08 * level, filter: { type: 'highpass', f: 3500 } })
}
