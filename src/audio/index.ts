// The game's sound effects (not in Unity, which had no audio): what the rest of the app calls. Each
// call picks the moment's variation (variation.ts) and plays a voice (voices.ts) through the engine
// (engine.ts). All of it is fire-and-forget and cheap: call these from event handlers and
// animation start points, never from a frame loop.
import { createBus, initAudio, play, setSoundEnabled, type Bus } from './engine'
import { Rotation, targetNote, tickCount, tickTimes } from './variation'
import * as V from './voices'

export { createBus, initAudio, setSoundEnabled, type Bus }

/** The 3D buttons' three key shapes take turns (never one three times running). */
const caps = new Rotation<number>([
  [0, 1],
  [1, 1],
  [2, 1],
])
/** The shape the button now held down was given, so its release matches it. */
let held: { profile: number; at: number } | null = null

const now = () => performance.now()

export const sfx = {
  // ---------------------------------------------------------------- buttons
  /** A 3D button pressed down. */
  press() {
    const profile = caps.next()
    held = { profile, at: now() }
    play('keyDown', V.keyDown, { profile })
  },
  /** A 3D button clicked (coming back up). */
  release() {
    const profile = held && now() - held.at < 2000 ? held.profile : caps.next()
    held = null
    play('keyUp', V.keyUp, { profile })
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
  step: (value: number) => play('step', V.step, { value }),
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
    over: (id: string) => play('hover', V.hover, { note: targetNote(id, 0, 7) }),
    drop: () => play('drop', V.drop, undefined),
    swap: () => play('swap', V.swap, undefined),
    /** Back where it came from (dropped nowhere, or sent back to the pile). */
    back: () => play('putBack', V.putBack, undefined),
    /** A ballot's last card gliding in by itself, landing after `delay` seconds. */
    autoFill: (delay = 0) => play('autoFill', V.autoFill, undefined, { delay }),
  },
  /** `count` cards flying to new places, `stagger` s apart, each landing `flight` s after it leaves (after `delay`). */
  riffle: (count: number, stagger: number, flight = 0.2, delay = 0.05) => play('riffle', V.riffle, { count, stagger, flight }, { delay }),

  // ---------------------------------------------------------------- little extras
  dice: () => play('dice', V.dice, undefined),
  popup: (open: boolean) => play('popup', V.popup, { open }),
  nameAdd: () => play('nameAdd', V.nameAdd, undefined),
  poof: () => play('poof', V.poof, undefined),
  sideSwap: () => play('sideSwap', V.sideSwap, undefined),
  stamp: () => play('stamp', V.stamp, undefined),
  verdict: (correct: boolean) => play('verdict', V.verdict, { correct }),
  poke: (delay = 0) => play('poke', V.poke, undefined, { delay }),
  /** The accuser's gavel coming down, `delay` s from now. */
  gavel: (delay = 0) => play('gavelKnock', V.gavelKnock, undefined, { delay }),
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
  /** The new-game / next-round title card (timings from motion.ts; its pieces set off a few frames in). */
  title: (kind: 'newGame' | 'nextRound', cardIn: number, hold: number, round = 1) =>
    kind === 'newGame'
      ? play('newGame', V.newGame, { cardIn, hold }, { delay: 0.04 })
      : play('nextRound', V.nextRound, { cardIn, hold, round }, { delay: 0.04 }),

  /** The opening jingle. */
  jingle: () => play('jingle', V.jingle, undefined),
}

/** How a dragged card ended up: put in a place, traded places with the card there, or went back. */
export type DragEnd = 'drop' | 'swap' | 'back'

/**
 * One card's drag: picked up on its first move, a tick for each new place it passes over (`null`:
 * over nothing), and a sound for how it ends. Make one per screen (`useState(dragSounds)`).
 */
export function dragSounds() {
  let active = false
  let over: string | null = null
  return {
    move(target: string | null) {
      if (!active) {
        active = true
        over = null
        sfx.drag.pickup()
      }
      if (target === over) return
      over = target
      if (target) sfx.drag.over(target)
    },
    end(how: DragEnd) {
      active = false
      over = null
      if (how === 'drop') sfx.drag.drop()
      else if (how === 'swap') sfx.drag.swap()
      else sfx.drag.back()
    },
  }
}

/** What a button sounds like (see useButton): pressed down, clicked, tapped while disabled. */
export interface ButtonSound {
  press?: () => void
  click?: () => void
  denied?: () => void
}

/** The chunky 3D buttons: a deep thock pressed down, a crisp tock let go. */
export const BUBBLE: ButtonSound = { press: sfx.press, click: sfx.release, denied: sfx.denied }
/** Flat buttons: a tick on the click. */
export const TICK: ButtonSound = { click: sfx.tick }
