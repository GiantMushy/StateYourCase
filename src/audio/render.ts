// Offline rendering, for previews (dev only; see scripts/sfx-preview.mjs): the same voices and
// master chain as the game, rendered into a buffer and written out as a WAV file.
import { buildChain } from './engine'
import { loadSamples } from './samples'
import { mulberry32, type Out, type Voice } from './synth'
import * as voices from './voices'

export const VOICES = Object.fromEntries(Object.entries(voices).filter(([, v]) => typeof v === 'function')) as Record<string, Voice<never>>

export interface RenderEvent {
  name: string
  params?: unknown
  /** Seconds from the start. */
  at: number
  seed?: number
}

/** Renders `events` into a stereo buffer `seconds` long. */
export async function render(events: RenderEvent[], seconds: number, sampleRate = 44100): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate)
  const chain = buildChain(ctx)
  const samples = await loadSamples(ctx)
  events.forEach((e, i) => {
    const voice = VOICES[e.name] as Voice<unknown> | undefined
    if (!voice) throw new Error(`No sound called ${e.name}`)
    const out: Out = { ctx, dest: chain.input, verb: chain.verb, noise: chain.noise, rand: mulberry32(e.seed ?? 1000 + i * 7919), samples }
    voice(out, e.at, e.params ?? {})
  })
  return ctx.startRendering()
}

/** 16-bit PCM WAV bytes for a buffer's channels. */
export function encodeWav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const n = channels[0]?.length ?? 0
  const ch = channels.length
  const bytes = new Uint8Array(44 + n * ch * 2)
  const view = new DataView(bytes.buffer)
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + n * ch * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, ch, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * ch * 2, true)
  view.setUint16(32, ch * 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, n * ch * 2, true)
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]))
      view.setInt16(44 + (i * ch + c) * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true)
    }
  }
  return bytes
}

/** Renders `events` and returns the WAV as base64 (for the preview script to save). */
export async function renderWavBase64(events: RenderEvent[], seconds: number): Promise<string> {
  const buf = await render(events, seconds)
  const wav = encodeWav([buf.getChannelData(0), buf.getChannelData(1)], buf.sampleRate)
  let s = ''
  for (let i = 0; i < wav.length; i += 0x8000) s += String.fromCharCode(...wav.subarray(i, i + 0x8000))
  return btoa(s)
}
