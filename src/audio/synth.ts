// Building blocks for the game's sounds (not in Unity, which had none): every sound is synthesized
// with the Web Audio API from oscillators, noise and filters, so there are no sound files, and each
// play can vary. A sound is a `Voice`: a function that schedules nodes on any BaseAudioContext,
// live (engine.ts) or offline (render.ts, for previews), from a seeded random source, so a logged
// play can be rendered again exactly.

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
  noise?: { a: number; d: number; lp?: number; hp?: number }
  gain: number
  /** Frequencies jittered by up to this fraction, levels and ring times by twice that: no two hits alike. */
  vary?: number
  /** Soft saturation (0 for none): thickens a knock. */
  drive?: number
}

/**
 * A knock, click or clack: modal synthesis of something struck, rendered into a short buffer
 * (a few decaying sinusoids for its resonances, a burst of contact noise, a little saturation).
 * Plastic, wood and metal parts sound like this, which oscillators and filters only imitate.
 */
export function hit(o: Out, t: number, s: HitSpec) {
  const { ctx, rand } = o
  const sr = ctx.sampleRate
  const vary = s.vary ?? 0.05
  const jitter = (x: number, k: number) => x * (1 + (rand() * 2 - 1) * k)
  const modes = s.modes.map((m) => ({ ...m, f: jitter(m.f, vary), d: jitter(m.d, vary * 2), a: jitter(m.a, vary * 2) }))
  const len = Math.max(0.01, ...modes.map((m) => m.d), s.noise?.d ?? 0) + 0.005
  const n = Math.ceil(len * sr)
  const buf = ctx.createBuffer(1, n, sr)
  const x = buf.getChannelData(0)
  for (const m of modes) {
    const k = 6.9 / m.d / sr
    const drop = m.drop ?? 0
    let phase = rand() * Math.PI * 2
    for (let i = 0; i < n; i++) {
      const amp = m.a * Math.exp(-k * i)
      if (amp < 1e-5) break
      x[i] += amp * Math.sin(phase)
      phase += (2 * Math.PI * m.f * (1 + drop * Math.exp(-i / (0.015 * sr)))) / sr
    }
  }
  if (s.noise) {
    const { a, d } = s.noise
    const lp = s.noise.lp ? 1 - Math.exp((-2 * Math.PI * s.noise.lp) / sr) : 1
    const hp = s.noise.hp ? Math.exp((-2 * Math.PI * s.noise.hp) / sr) : 0
    const k = 6.9 / d / sr
    let low = 0
    let prevIn = 0
    let high = 0
    const end = Math.min(n, Math.ceil(d * sr))
    for (let i = 0; i < end; i++) {
      low += lp * (rand() * 2 - 1 - low)
      high = hp * (high + low - prevIn)
      prevIn = low
      x[i] += (hp ? high : low) * a * Math.exp(-k * i)
    }
  }
  // A 0.3 ms fade in (no click from the very first sample) and the saturation.
  const fade = Math.ceil(0.0003 * sr)
  const drive = s.drive ?? 0
  const norm = drive ? Math.tanh(drive) : 1
  for (let i = 0; i < n; i++) {
    let v = x[i] * (i < fade ? i / fade : 1)
    if (drive) v = Math.tanh(v * drive) / norm
    x[i] = v
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  const g = ctx.createGain()
  g.gain.value = s.gain
  src.connect(g)
  connectTail(o, g, s)
  src.start(t)
  return t + len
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
