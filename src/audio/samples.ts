// The few recorded sounds: the cassette deck's keys and tapes, cut from CC0 recordings of real
// decks (public/sfx/CREDITS.md). Everything else is synthesized. They load once the audio context
// exists (a fetch and a decode each, ~140 kB in all); a voice whose recording isn't loaded yet (or
// failed to load) falls back to its synthesized version.

/** Recordings by name, relative to the site root. */
export const SAMPLE_FILES = {
  'deck/press-1': 'sfx/deck/press-1.wav',
  'deck/press-2': 'sfx/deck/press-2.wav',
  'deck/press-3': 'sfx/deck/press-3.wav',
  'deck/press-heavy': 'sfx/deck/press-heavy.wav',
  'deck/release': 'sfx/deck/release.wav',
  'deck/eject': 'sfx/deck/eject.wav',
  'deck/insert': 'sfx/deck/insert.wav',
} as const

export type SampleName = keyof typeof SAMPLE_FILES
export type Samples = ReadonlyMap<SampleName, AudioBuffer>

/** Where the cassette lands in `deck/insert` (s): its main clunk, lined up with the tape dropping in. */
export const INSERT_HIT = 0.362

const loading = new WeakMap<BaseAudioContext, Promise<Samples>>()

/** Loads and decodes every recording for `ctx` (once per context). */
export function loadSamples(ctx: BaseAudioContext): Promise<Samples> {
  let p = loading.get(ctx)
  if (!p) {
    p = (async () => {
      const map = new Map<SampleName, AudioBuffer>()
      await Promise.all(
        (Object.entries(SAMPLE_FILES) as [SampleName, string][]).map(async ([name, file]) => {
          try {
            const res = await fetch(`${import.meta.env.BASE_URL}${file}`)
            // Status 0 is fine: the iOS app (Capacitor's WebViewAssetHandler) serves audio files,
            // by extension, with a plain non-HTTP response, which fetch reports as status 0 (not
            // `ok`) though the body is the whole file. A wrong body fails to decode below.
            if (res.status >= 400) return
            map.set(name, await ctx.decodeAudioData(await res.arrayBuffer()))
          } catch {
            // Missing or undecodable: that voice synthesizes instead.
          }
        }),
      )
      return map
    })()
    loading.set(ctx, p)
  }
  return p
}
