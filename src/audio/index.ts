// The game's sound effects (not in Unity, which had no audio): what the rest of the app calls. Each
// call picks the moment's variation (variation.ts) and plays a voice (voices.ts) through the engine
// (engine.ts). All of it is fire-and-forget and cheap: call these from event handlers and
// animation start points, never from a frame loop.
import { createBus, initAudio, play, setSoundEnabled, type Bus } from './engine'
import { NoteWalker, Rotation, targetNote, tickCount, tickTimes } from './variation'
import * as V from './voices'

export { createBus, initAudio, setSoundEnabled, type Bus }

/** Button notes (PENTATONIC indices): release bubbles from B4 to D6, the press an octave under. */
const buttons = new NoteWalker(4, 10)
const bubbleKinds = new Rotation<V.BubbleKind>([
  ['bloop', 0.5],
  ['plink', 0.3],
  ['pop', 0.2],
])
/** The note the button now held down was given, so its release answers it. */
let held: { note: number; at: number } | null = null
/** Notes for drops and pick-ups (a little lower than the buttons). */
const drops = new NoteWalker(3, 9)

const now = () => performance.now()

export const sfx = {
  // ---------------------------------------------------------------- buttons
  /** A 3D button pressed down. */
  press() {
    const note = buttons.next(now())
    held = { note, at: now() }
    play('bubblePress', V.bubblePress, { note })
  },
  /** A 3D button clicked (coming back up). */
  release() {
    const note = held && now() - held.at < 2000 ? held.note : buttons.next(now())
    held = null
    play('bubbleRelease', V.bubbleRelease, { note, kind: bubbleKinds.next() })
  },
  /** A tap on a button that can't be pressed. */
  denied: () => play('denied', V.denied, undefined),
  /** A flat button (menu rows, icons). */
  tick: () => play('tick', V.tick, {}),
  back: () => play('back', V.back, undefined),
  menu: (open: boolean) => play('menuSlide', V.menuSlide, { open }),
  /** A setting's thumb flipping; it lands `land` seconds later. */
  toggle: (on: boolean, land: number) => play('toggle', V.toggle, { on, land }),
  /** A count's − / + key (`value`: the new count, 1–5). */
  step: (value: number) => play('step', V.step, { note: 4 + value }),
  tab: () => play('tab', V.tab, undefined),

  // ---------------------------------------------------------------- cassette deck
  deck: {
    press: (heavy = false) => play('deckPress', V.deckPress, { heavy }),
    latch: (delay = 0.03) => play('deckLatch', V.deckLatch, undefined, { delay }),
    /** A latched key springing back up. */
    release: () => play('deckRelease', V.deckRelease, undefined),
    motor: (on: boolean, delay = 0) => play('motor', V.motor, { on }, { delay }),
    swap: (incoming: boolean, duration: number) => play('tapeSwap', V.tapeSwap, { incoming, duration }),
    timeUp: () => play('timeUp', V.timeUp, undefined),
    /** `left`: whole seconds left, 5…1. */
    countdown: (left: number) => play('countdown', V.countdown, { left }),
  },

  // ---------------------------------------------------------------- drag and drop
  drag: {
    pickup: () => play('pickup', V.pickup, undefined),
    /** Dragged over the drop target `id` (each target keeps its note). */
    over: (id: string) => play('hover', V.hover, { note: targetNote(id, 6, 11) }),
    drop: () => play('drop', V.drop, { note: drops.next(now()) + 5 }),
    swap: () => play('swap', V.swap, { note: drops.next(now()) + 5 }),
    /** Back where it came from (dropped nowhere, or sent back to the pile). */
    back: () => play('putBack', V.putBack, undefined),
    /** A ballot's last card gliding in by itself, landing after `delay` seconds. */
    autoFill: (delay = 0) => play('autoFill', V.autoFill, { note: drops.next(now()) + 5 }, { delay }),
  },
  /** `count` cards flying to new places, `stagger` s apart, each landing `flight` s after it leaves. */
  riffle: (count: number, stagger: number, flight = 0.22) => play('riffle', V.riffle, { count, stagger, flight }),

  // ---------------------------------------------------------------- little extras
  dice: () => play('dice', V.dice, undefined),
  popup: (open: boolean) => play('popup', V.popup, { open }),
  nameAdd: () => play('nameAdd', V.nameAdd, { note: buttons.next(now()) }),
  poof: () => play('poof', V.poof, undefined),
  sideSwap: () => play('sideSwap', V.sideSwap, undefined),
  stamp: () => play('stamp', V.stamp, undefined),
  verdict: (correct: boolean) => play('verdict', V.verdict, { correct }),
  poke: (delay = 0) => play('poke', V.poke, undefined, { delay }),
  packSettle: () => play('packSettle', V.packSettle, undefined),
  /** The corruption card flipped to its face (`reveal`) or back. Never tells which card it is. */
  cardFlip: (reveal: boolean) => play('cardFlip', V.cardFlip, { reveal }),

  // ---------------------------------------------------------------- scoreboard
  score: {
    callout: (hold: number, bus?: Bus) => play('callout', V.callout, { hold }, { bus }),
    impact: (phase: number, bus?: Bus) => play('impact', V.impact, { phase }, { bus }),
    /** The bars moving over `duration` s, by up to `points`; `down` for a deduction. */
    grow: (duration: number, points: number, down: boolean, bus?: Bus) =>
      play('grow', V.grow, { duration, down, ticks: tickTimes(duration, tickCount(points), down ? 'inOut' : 'out') }, { bus }),
    climb: (bus?: Bus) => play('floorClimb', V.floorClimb, undefined, { bus }),
    skip: () => play('skip', V.skip, undefined),
    winners: (final: boolean) => play('winners', V.winners, { final }),
  },

  // ---------------------------------------------------------------- screen changes
  /** The new-game / next-round title card (timings from motion.ts). */
  title: (kind: 'newGame' | 'nextRound', cardIn: number, hold: number, round = 1) =>
    kind === 'newGame' ? play('newGame', V.newGame, { cardIn, hold }) : play('nextRound', V.nextRound, { cardIn, hold, round }),

  /** The opening jingle. */
  jingle: () => play('jingle', V.jingle, undefined),
}

/** What a button sounds like (see useButton): pressed down, clicked, tapped while disabled. */
export interface ButtonSound {
  press?: () => void
  click?: () => void
  denied?: () => void
}

/** The chunky 3D buttons: a bubble pressed down and a bubble let go. */
export const BUBBLE: ButtonSound = { press: sfx.press, click: sfx.release, denied: sfx.denied }
/** Flat buttons: a tick on the click. */
export const TICK: ButtonSound = { click: sfx.tick }
