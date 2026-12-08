// Listening tests (dev only): each sound in a short scene, rendered offline by
// scripts/sfx-preview.mjs into test-results/sfx/<name>.wav. Repeated sounds use the same variation
// logic as the game, so the files show how much they vary.
import { mulberry32 } from './synth'
import { Rotation, targetNote, tickCount, tickTimes } from './variation'
import type { RenderEvent } from './render'

export interface Preview {
  /** A line about what to listen for. */
  title: string
  seconds: number
  events: RenderEvent[]
}

/** Taps on 3D buttons, `gaps` apart (s): the key going down, and its release as it clicks. */
function taps(gaps: number[], seed: number): RenderEvent[] {
  const caps = new Rotation<number>(
    [
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    mulberry32(seed),
  )
  const events: RenderEvent[] = []
  let t = 0.15
  for (const gap of gaps) {
    const profile = caps.next()
    events.push({ name: 'keyDown', params: { profile }, at: t })
    events.push({ name: 'keyUp', params: { profile }, at: t + 0.13 })
    t += gap
  }
  return events
}

const seq = (name: string, times: number[], params?: (i: number) => unknown): RenderEvent[] => times.map((at, i) => ({ name, at, params: params?.(i) }))

export const PREVIEWS: Record<string, Preview> = {
  '01-button-taps': {
    title: 'Ten 3D-button taps, unhurried: a deep "thock" going down, a crisp "tock" coming up, each one different',
    seconds: 9.5,
    events: taps([0.9, 0.85, 1.0, 0.8, 0.95, 0.9, 0.85, 1.0, 0.9, 0.9], 11),
  },
  '02-button-taps-quick': {
    title: 'Quick taps, as when tapping through screens',
    seconds: 6,
    events: taps([0.28, 0.3, 0.26, 0.32, 0.3, 0.28, 1.6, 0.3, 0.3, 0.3, 0.3], 23),
  },
  '03-flat-buttons': {
    title: 'Menu row ticks, the back arrow, a disabled button (two dead knocks), a tab, the menu out and back',
    seconds: 5.2,
    events: [
      ...seq('tick', [0.15, 0.55, 0.95], () => ({})),
      ...seq('back', [1.5, 2.0]),
      ...seq('denied', [2.6]),
      ...seq('tab', [3.2]),
      { name: 'menuSlide', params: { open: true }, at: 3.7 },
      { name: 'menuSlide', params: { open: false }, at: 4.5 },
    ],
  },
  '04-settings': {
    title: 'Setting thumbs on, off, on; the Sound row; − + count keys',
    seconds: 4.4,
    events: [
      { name: 'toggle', params: { on: true, land: 0.44 }, at: 0.1 },
      { name: 'toggle', params: { on: false, land: 0.44 }, at: 1.0 },
      { name: 'toggle', params: { on: true, land: 0.44 }, at: 1.9 },
      ...seq('step', [2.9, 3.2, 3.5, 3.8], (i) => ({ value: [2, 3, 4, 3][i] })),
    ],
  },
  '05-cassette-deck': {
    title: 'Play (clack, latch, motor), Pause (Play pops up), Play, Stop: the tape swap, then the 5-4-3-2-1 ticks and time up',
    seconds: 9,
    events: [
      { name: 'deckPress', params: {}, at: 0.2 },
      { name: 'deckLatch', at: 0.23 },
      { name: 'motor', params: { on: true }, at: 0.3 },
      { name: 'deckPress', params: {}, at: 1.4 },
      { name: 'deckLatch', at: 1.43 },
      { name: 'deckRelease', at: 1.46 },
      { name: 'motor', params: { on: false }, at: 1.45 },
      { name: 'deckPress', params: {}, at: 2.4 },
      { name: 'deckLatch', at: 2.43 },
      { name: 'deckRelease', at: 2.45 },
      { name: 'motor', params: { on: true }, at: 2.5 },
      { name: 'deckPress', params: { heavy: true }, at: 3.6 },
      { name: 'deckRelease', at: 3.75 },
      { name: 'motor', params: { on: false }, at: 3.75 },
      { name: 'tapeSwap', params: { incoming: true, duration: 0.9 }, at: 3.78 },
      // The last five seconds (here half a second apart), then time up.
      ...seq('countdown', [5.0, 5.5, 6.0, 6.5, 7.0], (i) => ({ left: 5 - i })),
      { name: 'timeUp', at: 7.5 },
    ],
  },
  '06-drag-and-drop': {
    title: 'Pick up, drag over three slots (each its own tick), put down; again with a swap; one put back; an auto-filled last slot',
    seconds: 7.5,
    events: [
      { name: 'pickup', at: 0.2 },
      ...seq('hover', [0.55, 0.85, 1.15], (i) => ({ note: targetNote(`slot:${i + 1}`, 0, 7) })),
      { name: 'drop', at: 1.55 },
      { name: 'pickup', at: 2.4 },
      ...seq('hover', [2.75, 3.05], (i) => ({ note: targetNote(`slot:${2 - i}`, 0, 7) })),
      { name: 'swap', at: 3.45 },
      { name: 'pickup', at: 4.3 },
      { name: 'putBack', at: 4.9 },
      { name: 'autoFill', at: 6.0 },
    ],
  },
  '07-card-shuffle': {
    title: "Assign Groups' Shuffle: eight cards riffling to their places",
    seconds: 1.6,
    events: [{ name: 'riffle', params: { count: 8, stagger: 0.035, flight: 0.22 }, at: 0.1 }],
  },
  '08-corruption-card': {
    title: 'The corruption card flipped over (held), then back; twice. The same for every card',
    seconds: 4,
    events: [
      { name: 'cardFlip', params: { reveal: true }, at: 0.15 },
      { name: 'cardFlip', params: { reveal: false }, at: 1.4 },
      { name: 'cardFlip', params: { reveal: true }, at: 2.2 },
      { name: 'cardFlip', params: { reveal: false }, at: 3.3 },
    ],
  },
  '09-score-reveal': {
    title: 'A reveal: votes called out (drum roll), land, counters tick up; a metric; a penalty ticking down; back to zero; skip; winners',
    seconds: 9.5,
    events: [
      { name: 'callout', params: { hold: 0.85 }, at: 0.3 },
      { name: 'impact', params: { phase: 0 }, at: 1.15 },
      { name: 'grow', params: { duration: 0.4, down: false, ticks: tickTimes(0.4, tickCount(110), 'out') }, at: 1.15 },
      { name: 'callout', params: { hold: 0.85 }, at: 2.0 },
      { name: 'impact', params: { phase: 1 }, at: 2.85 },
      { name: 'grow', params: { duration: 0.4, down: false, ticks: tickTimes(0.4, tickCount(50), 'out') }, at: 2.85 },
      { name: 'callout', params: { hold: 0.85 }, at: 3.7 },
      { name: 'impact', params: { phase: 4 }, at: 4.55 },
      { name: 'grow', params: { duration: 0.5, down: true, ticks: tickTimes(0.5, tickCount(60), 'inOut') }, at: 4.55 },
      { name: 'floorClimb', at: 5.75 },
      { name: 'skip', at: 6.5 },
      { name: 'winners', params: { final: false }, at: 7.0 },
    ],
  },
  '10-game-over': {
    title: "The final scoreboard: the winners' chord opening up",
    seconds: 3,
    events: [{ name: 'winners', params: { final: true }, at: 0.15 }],
  },
  '11-new-game-and-next-round': {
    title: 'New game (falls away, the card lands with a low chord, clears), then round 2 (launches up, the card arrives with a chord)',
    seconds: 5,
    events: [
      { name: 'newGame', params: { cardIn: 0.36, hold: 1 }, at: 0.15 },
      { name: 'nextRound', params: { cardIn: 0.26, hold: 0.95, round: 2 }, at: 2.8 },
    ],
  },
  '12-opening-jingle': {
    title: 'The opening: a rise, the gavel twice (order, order), a warm open chord',
    seconds: 2.6,
    events: [{ name: 'jingle', at: 0.15 }],
  },
  '13-extras': {
    title: 'Topic dice ×2, popup open/close, name added / removed, sides swapped, stamp, accusation right / wrong, poke, pack settles',
    seconds: 9,
    events: [
      ...seq('dice', [0.15, 0.9]),
      { name: 'popup', params: { open: true }, at: 1.8 },
      { name: 'popup', params: { open: false }, at: 2.4 },
      { name: 'nameAdd', at: 3.0 },
      { name: 'poof', at: 3.5 },
      { name: 'sideSwap', at: 4.1 },
      { name: 'stamp', at: 4.8 },
      { name: 'verdict', params: { correct: true }, at: 5.4 },
      { name: 'verdict', params: { correct: false }, at: 6.5 },
      { name: 'poke', at: 7.6 },
      { name: 'packSettle', at: 8.2 },
    ],
  },
}
