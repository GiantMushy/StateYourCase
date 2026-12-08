// Building blocks for the game's sounds (not in Unity, which had none): almost every sound is
// synthesized with the Web Audio API from oscillators, noise and filters (only the cassette deck
// plays recordings: samples.ts), and each play can vary. A sound is a `Voice`: a function that
// schedules nodes on any BaseAudioContext, live (engine.ts) or offline (render.ts, for previews),
// from a seeded random source, so a logged play can be rendered again exactly.
import type { SampleName, Samples } from './samples'

/** Where a voice plays. */
export interface Out {
  ctx: BaseAudioContext
  /** The dry input (the master chain, or a bus that can be cut). */
  dest: AudioNode
  /** The reverb send's input, or null. */
  verb: AudioNode | null
  /** Two seconds of white noise, shared. */
  noise: AudioBuffer
  rand: Rand
  /** The recordings loaded so far (samples.ts); a voice without its recording synthesizes. */
  samples?: Samples
}

/** Schedules a sound starting at `t` (context seconds). */
export type Voice<P = void> = (o: Out, t: number, p: P) => void

export type Rand = () => number

/** A small seeded generator (mulberry32): the same seed gives the same sound. */
export function mulberry32(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (r: Rand, a: number, b: number) => a + (b - a) * r()
/** A frequency nudged by up to ±`cents`. */
export const detune = (r: Rand, hz: number, cents: number) => hz * 2 ** (between(r, -cents, cents) / 1200)

export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12)


/** Two seconds of white noise for `ctx`. */
export function makeNoise(ctx: BaseAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2), ctx.sampleRate)
  const data = buf.getChannelData(0)
  const r = mulberry32(0x5eed)
  for (let i = 0; i < data.length; i++) data[i] = r() * 2 - 1
  return buf
}

/**
 * A soft room: a short stereo tail of filtered, decaying noise (about 0.9 s), mixed in quietly so
 * the sounds sit in a space rather than right in the speaker.
 */
export function makeImpulse(ctx: BaseAudioContext, seconds = 0.9): AudioBuffer {
  const n = Math.round(ctx.sampleRate * seconds)
  const buf = ctx.createBuffer(2, n, ctx.sampleRate)
  const r = mulberry32(0x7e7b)
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const u = i / n
      // One-pole low-pass that closes as the tail decays (high frequencies die first).
      const k = 0.55 - 0.45 * u
      lp += k * (r() * 2 - 1 - lp)
      data[i] = lp * Math.pow(1 - u, 2.2) * (i < 64 ? i / 64 : 1)
    }
  }
  return buf
}

/** The chain after a voice: optional filter, pan, then the dry output and the reverb send. */
interface Tail {
  pan?: number
  /** Reverb send level (0–1). */
  verb?: number
  dest?: AudioNode
}

function connectTail(o: Out, node: AudioNode, { pan = 0, verb = 0, dest }: Tail) {
  let last = node
  if (pan && 'createStereoPanner' in o.ctx) {
    const p = o.ctx.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    last.connect(p)
    last = p
  }
  last.connect(dest ?? o.dest)
  if (verb > 0 && o.verb) {
    const send = o.ctx.createGain()
    send.gain.value = verb
    last.connect(send)
    send.connect(o.verb)
  }
}

/**
 * An attack–decay envelope on `g`: silent at `t`, `peak` after `a`, then an exponential decay that
 * is ~60 dB down after `d`. Returns when it is silent.
 */
export function envelope(g: AudioParam, t: number, peak: number, a: number, d: number) {
  // Silent before `t` too: a source starting between two samples sends one sample through ahead
  // of the first event, at the param's own value (a gain's is 1: a click up to full scale).
  g.value = 0
  g.setValueAtTime(0, t)
  g.linearRampToValueAtTime(peak, t + a)
  g.setTargetAtTime(0, t + a, d / 6.9)
  return t + a + d
}

export interface FilterSpec {
  type: BiquadFilterType
  f: number
  /** Sweep to this frequency over `sweep` seconds. */
  f2?: number
  sweep?: number
  q?: number
}

function filter(o: Out, t: number, spec: FilterSpec) {
  const f = o.ctx.createBiquadFilter()
  f.type = spec.type
  f.Q.value = spec.q ?? 0.7
  f.frequency.setValueAtTime(spec.f, t)
  if (spec.f2 !== undefined) f.frequency.exponentialRampToValueAtTime(Math.max(20, spec.f2), t + (spec.sweep ?? 0.1))
  return f
}

export interface ToneSpec extends Tail {
  type?: OscillatorType
  /** Start frequency (Hz). */
  f: number
  /** Glide to this frequency… */
  f2?: number
  /** …over this long (s). */
  glide?: number
  /** Glide in a straight line (default: exponential). */
  linear?: boolean
  /** Attack and decay (s); `gain` is the peak. */
  a?: number
  d: number
  gain: number
  filter?: FilterSpec
  /** Vibrato: rate (Hz) and depth (cents). */
  vibrato?: [number, number]
}

/** One oscillator through an envelope (and a filter), with an optional pitch glide. */
export function tone(o: Out, t: number, s: ToneSpec) {
  const { ctx } = o
  const osc = ctx.createOscillator()
  osc.type = s.type ?? 'sine'
  osc.frequency.setValueAtTime(s.f, t)
  if (s.f2 !== undefined) {
    const end = t + (s.glide ?? 0.05)
    if (s.linear) osc.frequency.linearRampToValueAtTime(s.f2, end)
    else osc.frequency.exponentialRampToValueAtTime(Math.max(1, s.f2), end)
  }
  let vib: OscillatorNode | null = null
  if (s.vibrato) {
    vib = ctx.createOscillator()
    vib.frequency.value = s.vibrato[0]
    const depth = ctx.createGain()
    depth.gain.value = s.vibrato[1]
    vib.connect(depth)
    depth.connect(osc.detune)
  }
  const g = ctx.createGain()
  const end = envelope(g.gain, t, s.gain, s.a ?? 0.003, s.d)
  osc.connect(g)
  let out: AudioNode = g
  if (s.filter) {
    const f = filter(o, t, s.filter)
    g.connect(f)
    out = f
  }
  connectTail(o, out, s)
  osc.start(t)
  osc.stop(end + 0.05)
  vib?.start(t)
  vib?.stop(end + 0.05)
  return end
}

export interface NoiseSpec extends Tail {
  a?: number
  d: number
  gain: number
  filter?: FilterSpec
  /** A second filter in series (e.g. a high-pass under a band-pass). */
  filter2?: FilterSpec
  /** Playback rate of the noise (lower: darker, grainier). */
  rate?: number
}

/** A burst of filtered noise. */
export function noise(o: Out, t: number, s: NoiseSpec) {
  const { ctx } = o
  const src = ctx.createBufferSource()
  src.buffer = o.noise
  src.playbackRate.value = s.rate ?? 1
  const g = ctx.createGain()
  const end = envelope(g.gain, t, s.gain, s.a ?? 0.001, s.d)
  let out: AudioNode = src
  for (const spec of [s.filter, s.filter2]) {
    if (!spec) continue
    const f = filter(o, t, spec)
    out.connect(f)
    out = f
  }
  out.connect(g)
  connectTail(o, g, s)
  const length = end - t + 0.05
  src.start(t, o.rand() * Math.max(0, o.noise.duration - length - 0.01))
  src.stop(end + 0.05)
  return end
}

/** A noise swell (attack, then release) through a swept filter: whooshes and swishes. */
export function swell(o: Out, t: number, s: Omit<NoiseSpec, 'a' | 'd'> & { rise: number; fall: number }) {
  const { ctx } = o
  const src = ctx.createBufferSource()
  src.buffer = o.noise
  src.playbackRate.value = s.rate ?? 1
  src.loop = true
  const g = ctx.createGain()
  g.gain.value = 0
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(s.gain, t + s.rise)
  g.gain.setTargetAtTime(0, t + s.rise, s.fall / 5)
  const end = t + s.rise + s.fall
  let out: AudioNode = src
  for (const spec of [s.filter, s.filter2]) {
    if (!spec) continue
    const f = filter(o, t, spec)
    out.connect(f)
    out = f
  }
  out.connect(g)
  connectTail(o, g, s)
  src.start(t, o.rand() * 1.5)
  src.stop(end + 0.05)
  return end
}

/** A bell: a few inharmonic partials, the higher ones dying first. */
export function bell(o: Out, t: number, s: Tail & { f: number; d: number; gain: number; partials?: readonly (readonly [number, number])[] }) {
  const partials = s.partials ?? [
    [1, 1],
    [2.0, 0.5],
    [2.76, 0.32],
    [5.4, 0.12],
    [8.93, 0.05],
  ]
  let end = t
  partials.forEach(([ratio, level], i) => {
    end = Math.max(end, tone(o, t, { f: s.f * ratio, d: s.d / (1 + i * 0.7), gain: s.gain * level, a: 0.002, pan: s.pan, verb: s.verb, dest: s.dest }))
  })
  return end
}

/** One resonance of a struck object: frequency (Hz), ring time to -60 dB (s), level, and how far
 * its pitch starts above `f` (a knock's pitch sinks in its first ~15 ms, e.g. 0.1 = 10% above). */
export interface Mode {
  f: number
  d: number
  a: number
  drop?: number
}

export interface HitSpec extends Tail {
  modes: readonly Mode[]
  /** The contact noise at the start: level, length (s), and its colour (one-pole low-/high-pass, Hz). */
  noise?: Burst
  gain: number
  /** Frequencies jittered by up to this fraction, levels and ring times by twice that: no two hits alike. */
  vary?: number
  /** Soft saturation (0 for none): thickens a knock. */
  drive?: number
}

/** A burst of noise: level, length to -60 dB (s), one-pole low-/high-pass (Hz). */
export interface Burst {
  a: number
  d: number
  lp?: number
  hp?: number
}

// Sample-level building blocks. Mechanical sounds (a deck key's clack, a cassette's rattle, a
// scrape) are made of events a millisecond or two apart, so they are rendered into a buffer
// sample by sample rather than scheduled as nodes.

/** Modes and bursts stop once 80 dB down. */
const SILENT = 1e-4

/**
 * Adds decaying sinusoids (`modes`, jittered by `vary`) into `x` from sample `at`; `wobble` warbles
 * them (springs). A steady mode runs as a two-multiply recurrence (a damped oscillator), so a whole
 * cassette swap renders in a few milliseconds even on a phone; only a gliding or warbling one
 * computes its phase sample by sample.
 */
export function addModes(x: Float32Array, sr: number, rand: Rand, modes: readonly Mode[], at = 0, vary = 0.05, wobble = 0) {
  const jitter = (v: number, k: number) => v * (1 + (rand() * 2 - 1) * k)
  for (const m0 of modes) {
    const f = jitter(m0.f, vary)
    const d = jitter(m0.d, vary * 2)
    const a = jitter(m0.a, vary * 2)
    if (a <= SILENT || f >= sr / 2) continue
    const decay = Math.exp(-6.9 / d / sr)
    const n = Math.min(x.length - Math.max(0, at), Math.ceil((Math.log(SILENT / a) / Math.log(decay)) | 0))
    const phase0 = rand() * Math.PI * 2
    const drop = m0.drop ?? 0
    const w = (2 * Math.PI * f) / sr
    const start = Math.max(0, at)
    if (!drop && !wobble) {
      // y[k] = 2·r·cos(w)·y[k-1] − r²·y[k-2]: an exponentially decaying sine.
      const c = 2 * decay * Math.cos(w)
      const r2 = decay * decay
      let y1 = a * Math.sin(phase0 - w) / decay
      let y0 = a * Math.sin(phase0)
      for (let k = 0; k < n; k++) {
        x[start + k] += y0
        const y = c * y0 - r2 * y1
        y1 = y0
        y0 = y
      }
      continue
    }
    const wobbleRate = (2 * Math.PI * (18 + rand() * 14)) / sr
    const dropDecay = Math.exp(-1 / (0.015 * sr))
    let amp = a
    let bend = drop
    let phase = phase0
    for (let k = 0; k < n; k++) {
      x[start + k] += amp * Math.sin(phase)
      phase += w * (1 + bend + (wobble ? wobble * Math.sin(k * wobbleRate) : 0))
      amp *= decay
      bend *= dropDecay
    }
  }
}

/** Adds a decaying burst of filtered noise into `x` from sample `at`. */
export function addBurst(x: Float32Array, sr: number, rand: Rand, b: Burst, at = 0) {
  const lp = b.lp ? 1 - Math.exp((-2 * Math.PI * b.lp) / sr) : 1
  const hp = b.hp ? Math.exp((-2 * Math.PI * b.hp) / sr) : 0
  const decay = Math.exp(-6.9 / b.d / sr)
  let env = b.a
  let low = 0
  let prev = 0
  let high = 0
  const end = Math.min(x.length, at + Math.ceil(b.d * sr))
  for (let i = Math.max(0, at); i < end && env > SILENT * 0.1; i++) {
    low += lp * (rand() * 2 - 1 - low)
    high = hp * (high + low - prev)
    prev = low
    x[i] += (hp ? high : low) * env
    env *= decay
  }
}

/**
 * Adds a scrape into `x`: stick-slip friction, a run of tiny noise grains (`density` per second)
 * over `dur` seconds from sample `at`, its level following `shape` (0–1 through the scrape → 0–1).
 */
export function addScrape(
  x: Float32Array,
  sr: number,
  rand: Rand,
  s: { at: number; dur: number; density: number; a: number; lp?: number; hp?: number; shape?: (u: number) => number },
) {
  const n = Math.ceil(s.dur * sr)
  const grains = Math.round(s.dur * s.density)
  for (let g = 0; g < grains; g++) {
    const u = rand()
    const level = (s.shape?.(u) ?? 1) * s.a * (0.3 + 0.7 * rand())
    addBurst(x, sr, rand, { a: level, d: 0.0008 + rand() * 0.0025, lp: s.lp, hp: s.hp }, s.at + Math.floor(u * n))
  }
}

/** A buffer `seconds` long to draw into, at `o`'s sample rate. */
export function samples(o: Out, seconds: number) {
  return new Float32Array(Math.ceil(seconds * o.ctx.sampleRate))
}

/** Plays drawn samples at `t`, faded in over 0.3 ms and softly saturated by `drive`. */
export function playSamples(o: Out, t: number, x: Float32Array, s: Tail & { gain: number; drive?: number }) {
  const { ctx } = o
  const fade = Math.ceil(0.0003 * ctx.sampleRate)
  const drive = s.drive ?? 0
  const norm = drive ? Math.tanh(drive) : 1
  for (let i = 0; i < x.length; i++) {
    let v = x[i] * (i < fade ? i / fade : 1)
    if (drive) v = Math.tanh(v * drive) / norm
    x[i] = v
  }
  const buf = ctx.createBuffer(1, x.length, ctx.sampleRate)
  buf.getChannelData(0).set(x)
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  g.gain.value = s.gain
  src.connect(g)
  connectTail(o, g, s)
  src.start(t)
  return t + x.length / ctx.sampleRate
}

/**
 * A knock, click or clack: modal synthesis of something struck (a few decaying sinusoids for its
 * resonances, a burst of contact noise, a little saturation). Plastic, wood and metal parts sound
 * like this, which oscillators and filters only imitate.
 */
export function hit(o: Out, t: number, s: HitSpec) {
  const len = Math.max(0.01, ...s.modes.map((m) => m.d * (1 + 2 * (s.vary ?? 0.05))), s.noise?.d ?? 0) + 0.005
  const x = samples(o, len)
  addModes(x, o.ctx.sampleRate, o.rand, s.modes, 0, s.vary ?? 0.05)
  if (s.noise) addBurst(x, o.ctx.sampleRate, o.rand, s.noise)
  return playSamples(o, t, x, s)
}

/**
 * A warm electric-piano note (two-operator FM, 1:1, whose brightness fades as it rings, with a
 * faint tine at the strike): for the few musical moments (the jingle, the winners).
 */
export function keys(o: Out, t: number, s: Tail & { f: number; d: number; gain: number }) {
  const { ctx } = o
  const car = ctx.createOscillator()
  car.frequency.value = s.f
  const mod = ctx.createOscillator()
  mod.frequency.value = s.f
  const idx = ctx.createGain()
  idx.gain.value = 0
  idx.gain.setValueAtTime(s.f * 1.6, t)
  idx.gain.setTargetAtTime(s.f * 0.25, t, 0.12)
  mod.connect(idx).connect(car.frequency)
  const g = ctx.createGain()
  const end = envelope(g.gain, t, s.gain, 0.004, s.d)
  // 1:1 FM puts a sideband at 0 Hz: block the DC it adds.
  const dc = ctx.createBiquadFilter()
  dc.type = 'highpass'
  dc.frequency.value = 25
  car.connect(dc).connect(g)
  connectTail(o, g, s)
  for (const osc of [car, mod]) {
    osc.start(t)
    osc.stop(end + 0.05)
  }
  if (s.f * 7 < ctx.sampleRate / 2.4) tone(o, t, { f: s.f * 7, d: 0.05, gain: s.gain * 0.12, pan: s.pan, verb: s.verb, dest: s.dest })
  return end
}

/** A loaded recording, or undefined (not loaded yet, or failed): the voice then synthesizes. */
export const recording = (o: Out, name: SampleName) => o.samples?.get(name)

/** Plays a recording at `t`, at `gain`, sped up or slowed by `rate` (1: as recorded). */
export function playBuffer(o: Out, t: number, buf: AudioBuffer, s: Tail & { gain: number; rate?: number }) {
  const src = o.ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = s.rate ?? 1
  const g = o.ctx.createGain()
  g.gain.value = s.gain
  src.connect(g)
  connectTail(o, g, s)
  src.start(Math.max(t, 0))
  return t + buf.duration / (s.rate ?? 1)
}
