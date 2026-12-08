// How the sounds keep from repeating: which note a tap lands on, which kind of bubble it makes, and
// when a counter's ticks fall. Pure, so it is unit-tested; the voices (voices.ts) do the rest.

export type Random = () => number

/**
 * Picks notes (PENTATONIC indices in lo…hi) for a run of taps. Taps close together climb the scale
 * a step or two at a time, so tapping along plays a little tune (wrapping back to the bottom past
 * the top); after a pause the next tap lands anywhere, though never on either of the last two notes.
 */
export class NoteWalker {
  private last = -1
  private prev = -1
  private lastAt = -Infinity
  private readonly lo: number
  private readonly hi: number
  /** Taps within this many ms of each other climb. */
  private readonly window: number
  private readonly rand: Random

  constructor(lo: number, hi: number, window = 1400, rand: Random = Math.random) {
    this.lo = lo
    this.hi = hi
    this.window = window
    this.rand = rand
  }

  next(now: number): number {
    const span = this.hi - this.lo + 1
    let n: number
    if (this.last >= 0 && now - this.lastAt < this.window) {
      n = this.last + (this.rand() < 0.75 ? 1 : 2)
      if (n > this.hi) n = this.lo + ((n - this.hi - 1) % span)
    } else {
      const free = Array.from({ length: span }, (_, i) => this.lo + i).filter((x) => x !== this.last && x !== this.prev)
      n = free[Math.floor(this.rand() * free.length) % free.length] ?? this.lo
    }
    this.prev = this.last
    this.last = n
    this.lastAt = now
    return n
  }
}

/**
 * Weighted picks that never give the same choice three times running (and favour a change after
 * one repeat).
 */
export class Rotation<T> {
  private history: T[] = []
  private readonly options: readonly (readonly [T, number])[]
  private readonly rand: Random

  constructor(options: readonly (readonly [T, number])[], rand: Random = Math.random) {
    this.options = options
    this.rand = rand
  }

  next(): T {
    const [a, b] = this.history
    const weights = this.options.map(([value, w]) => [value, a === value && b === value ? 0 : a === value ? w * 0.4 : w] as const)
    const total = weights.reduce((sum, [, w]) => sum + w, 0)
    let x = this.rand() * total
    let choice = weights[weights.length - 1][0]
    for (const [value, w] of weights) {
      if ((x -= w) < 0) {
        choice = value
        break
      }
    }
    this.history = [choice, ...this.history].slice(0, 2)
    return choice
  }
}

/** How many ticks a counter makes for a change of `points` (more points, more ticks, within reason). */
export const tickCount = (points: number) => Math.max(3, Math.min(12, Math.round(Math.abs(points) / 10)))

/**
 * When a counter animated over `duration` seconds passes each of `count` equal steps, for the
 * scoreboard's two curves: easeOutCubic (points coming in) and easeInOutCubic (deductions).
 * So the ticks bunch where the counter moves fastest.
 */
export function tickTimes(duration: number, count: number, curve: 'out' | 'inOut'): number[] {
  const at = (q: number) => {
    if (curve === 'out') return 1 - Math.cbrt(1 - q)
    return q < 0.5 ? Math.cbrt(q / 4) : 1 - Math.cbrt(2 * (1 - q)) / 2
  }
  return Array.from({ length: count }, (_, i) => duration * at((i + 1) / count))
}

/** A stable note for a drop target (`id`), so each place keeps its own pitch while a card is dragged around. */
export function targetNote(id: string, lo: number, hi: number) {
  // Slots are numbered: the first place is the highest note.
  const slot = /(\d+)\s*$/.exec(id)
  const span = hi - lo + 1
  if (slot) return hi - (Number(slot[1]) % span)
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return lo + (h % span)
}
