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
    title: 'Deck keys as played: Play (down, catches as you let go, motor), Pause (Play springs up), Play, Stop (Play springs up, tape out and the next one in), the last 5 seconds, time up',
    seconds: 10,
    events: [
      // Play.
      { name: 'deckPress', params: {}, at: 0.2 },
      { name: 'deckLatch', at: 0.36 },
      { name: 'deckRelease', at: 0.36 },
      { name: 'motor', params: { on: true }, at: 0.4 },
      // Pause.
      { name: 'deckPress', params: {}, at: 1.5 },
      { name: 'deckLatch', at: 1.66 },
      { name: 'deckRelease', at: 1.66 },
      { name: 'motor', params: { on: false }, at: 1.66 },
      // Play again.
      { name: 'deckPress', params: {}, at: 2.8 },
      { name: 'deckLatch', at: 2.95 },
      { name: 'deckRelease', at: 2.95 },
      { name: 'motor', params: { on: true }, at: 2.99 },
      // Stop: the tapes swap.
      { name: 'deckPress', params: { heavy: true }, at: 4.2 },
      { name: 'deckLatch', at: 4.36 },
      { name: 'deckRelease', at: 4.36 },
      { name: 'motor', params: { on: false }, at: 4.36 },
      { name: 'tapeSwap', params: { incoming: true, duration: 0.9 }, at: 4.4 },
      // The last five seconds (here half a second apart), then time up.
      ...seq('countdown', [6.2, 6.7, 7.2, 7.7, 8.2], (i) => ({ left: 5 - i })),
      { name: 'timeUp', at: 8.7 },
    ],
  },
  '05b-tape-out-and-in': {
    title: "The tape swap alone, twice: eject (catch, door, spring, the cassette popping up), out, the reels rewinding, in, drop, door shut; then the last team's tape just going out",
    seconds: 4.6,
    events: [
      { name: 'tapeSwap', params: { incoming: true, duration: 0.9 }, at: 0.15 },
      { name: 'tapeSwap', params: { incoming: true, duration: 0.9 }, at: 1.7 },
      { name: 'tapeSwap', params: { incoming: false, duration: 0.9 }, at: 3.3 },
    ],
  },
  '05c-deck-keys-alone': {
    title: 'Deck keys on their own, a second apart: three presses, a latch, a key thrown back up, a heavy Stop press',
    seconds: 6.2,
    events: [
      ...seq('deckPress', [0.1, 1.1, 2.1], () => ({})),
      { name: 'deckLatch', at: 3.1 },
      { name: 'deckRelease', at: 4.1 },
      { name: 'deckPress', params: { heavy: true }, at: 5.1 },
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
