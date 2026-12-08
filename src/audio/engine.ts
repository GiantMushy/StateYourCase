// The live sound engine: one AudioContext, created lazily, and the master chain every sound plays
// through (master volume → a gentle compressor → the speaker, plus a quiet reverb send). Playing a
// sound only schedules a few short-lived nodes on the audio thread: nothing re-renders, and no
// frame loop runs.
//
// Starting audio: browsers only let a page start sound after a user gesture, so the context is
// resumed on the first touch, click or key (and again after an interruption, e.g. a phone call
// on iOS). The native apps don't need that: Capacitor's web views allow playback without a gesture
// (Android: setMediaPlaybackRequiresUserGesture(false); iOS: mediaTypesRequiringUserActionForPlayback
// = []), so there the context runs from launch and the opening jingle plays straight away.
//
// iOS: the audio session is "ambient" (navigator.audioSession, iOS 17+), so the ring/silent
// switch mutes the game and the player's own music keeps playing under it.
import { loadSamples, type Samples } from './samples'
import { mulberry32, makeImpulse, makeNoise, type Out, type Voice } from './synth'

/** Overall level of the game's sounds. */
const MASTER = 0.8
/** Reverb return level. */
const VERB_RETURN = 0.4
/** Sounds are scheduled this far ahead, so their first sample is never in the past. */
const LEAD = 0.006
/** A gesture's resume() takes a moment: sounds asked for meanwhile still play (late by that much). */
const RESUME_GRACE_MS = 600

interface Chain {
  ctx: AudioContext
  input: GainNode
  verb: GainNode
  noise: AudioBuffer
  /** The recordings, once loaded. */
  samples?: Samples
}

let chain: Chain | null = null
let enabled = true
let resumedAt = -Infinity
/** The context may be created: from launch in the native apps, after the first gesture on the web. */
let allowed = false

const AudioCtor: typeof AudioContext | undefined =
  typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)

/** The master chain on `ctx` (live or offline): returns its input and reverb send. */
export function buildChain(ctx: BaseAudioContext) {
  const master = ctx.createGain()
  master.gain.value = MASTER
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -16
  comp.knee.value = 8
  comp.ratio.value = 4
  comp.attack.value = 0.003
  comp.release.value = 0.15
  master.connect(comp).connect(ctx.destination)
  const input = ctx.createGain()
  input.connect(master)
  const verb = ctx.createGain()
  const conv = ctx.createConvolver()
  conv.buffer = makeImpulse(ctx)
  const ret = ctx.createGain()
  ret.gain.value = VERB_RETURN
  verb.connect(conv).connect(ret).connect(master)
  return { input, verb, noise: makeNoise(ctx) }
}

function create(): Chain | null {
  if (chain) return chain
  if (!AudioCtor || !allowed) return null
  try {
    // Ambient: respects the silent switch and mixes with other apps' audio (iOS 17+).
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
    const ctx = new AudioCtor({ latencyHint: 'interactive' })
    const c: Chain = { ctx, ...buildChain(ctx) }
    chain = c
    void loadSamples(ctx).then((samples) => (c.samples = samples))
    // The native web views allow sound without a gesture, but a context can still start suspended.
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    ctx.addEventListener('statechange', listenForGestures)
    listenForGestures()
    return chain
  } catch {
    return null
  }
}

const GESTURES = ['pointerdown', 'touchend', 'mousedown', 'keydown'] as const

function onGesture() {
  allowed = true
  const c = create()
  if (!c || c.ctx.state === 'running') return
  resumedAt = performance.now()
  void c.ctx.resume().catch(() => {})
}

let listening = false
/** Waits for a gesture whenever the context isn't running (before the first one, or after an interruption). */
function listenForGestures() {
  const want = !chain || chain.ctx.state !== 'running'
  if (want === listening || typeof window === 'undefined') return
  listening = want
  for (const g of GESTURES) {
    if (want) window.addEventListener(g, onGesture, { capture: true, passive: true })
    else window.removeEventListener(g, onGesture, { capture: true })
  }
}

/**
 * Sets the engine up: in the native apps the context starts now (they allow sound without a
 * gesture); on the web it is created on the first gesture. Pauses the audio thread while the app
 * is in the background.
 */
export function initAudio(native: boolean) {
  if (typeof window === 'undefined') return
  // The native apps may always start sound. A browser may too, if the player has already been
  // playing on this site (Chrome's media engagement); otherwise the context waits for a gesture.
  allowed = true
  create()
  if (!native) listenForGestures()
  document.addEventListener('visibilitychange', () => {
    const c = chain?.ctx
    if (!c) return
    if (document.hidden) void c.suspend().catch(() => {})
    else void c.resume().catch(() => {})
  })
}

/** Sound on or off (the menu's Sound setting). */
export function setSoundEnabled(on: boolean) {
  enabled = on
}

/** Whether sounds would be heard right now (or in a moment, as a gesture's resume completes). */
function ready(c: Chain) {
  return c.ctx.state === 'running' || performance.now() - resumedAt < RESUME_GRACE_MS
}

/** A sub-mix that can be faded out at once (e.g. the score reveal's scheduled sounds, on skip). */
export interface Bus {
  /** Fades the bus out; sounds scheduled on it later still play. */
  cut(): void
  node: GainNode | null
}

export function createBus(): Bus {
  const c = chain
  if (!c) return { cut() {}, node: null }
  let node = c.ctx.createGain()
  node.connect(c.input)
  const bus: Bus = {
    node,
    cut() {
      const now = c.ctx.currentTime
      node.gain.setTargetAtTime(0, now, 0.015)
      const old = node
      setTimeout(() => old.disconnect(), 400)
      node = c.ctx.createGain()
      node.connect(c.input)
      bus.node = node
    },
  }
  return bus
}

/** What was played, for the dev log and the sound tour (see render.ts). */
export interface PlayedSound {
  name: string
  params: unknown
  seed: number
  /** performance.now() when it sounds. */
  at: number
}
const log: PlayedSound[] = []
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __sfxLog: PlayedSound[] }).__sfxLog = log

/** Plays `voice` (`name` for the log) now, or `delay` seconds from now. */
export function play<P>(name: string, voice: Voice<P>, params: P, opts: { delay?: number; bus?: Bus } = {}) {
  if (!enabled) return
  const c = create()
  if (!c || !ready(c)) return
  const seed = (Math.random() * 2 ** 32) >>> 0
  const delay = opts.delay ?? 0
  const out: Out = { ctx: c.ctx, dest: opts.bus?.node ?? c.input, verb: c.verb, noise: c.noise, rand: mulberry32(seed), samples: c.samples }
  try {
    voice(out, c.ctx.currentTime + LEAD + delay, params)
  } catch {
    // A sound must never break the game.
  }
  if (import.meta.env.DEV) {
    log.push({ name, params, seed, at: performance.now() + delay * 1000 })
    if (log.length > 2000) log.splice(0, 1000)
  }
}
