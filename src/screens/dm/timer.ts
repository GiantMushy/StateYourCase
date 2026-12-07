/** `TimeUp`: the turn's time ran out; the tape stays in until the DM presses Stop. */
export type TimerState = 'Stopped' | 'Running' | 'Paused' | 'TimeUp' | 'AllGroupsDone'

/** UpdateTimerText: whole minutes and seconds, floored. */
export function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * The counter's seconds, kept outside React state: they change every frame while the timer runs
 * and while it rewinds, and only the counter itself should redraw for that, not the whole screen.
 * `null`: no time (every group is done), shown as --:--.
 */
export interface Clock {
  get(): number | null
  set(seconds: number | null): void
  subscribe(listener: () => void): () => void
}

export function createClock(seconds: number | null): Clock {
  let value = seconds
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(s) {
      if (s === value) return
      value = s
      for (const l of listeners) l()
    },
    subscribe(l) {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}
