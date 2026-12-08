import { describe, expect, it } from 'vitest'
import { mulberry32 } from './synth'
import { Rotation, targetNote, tickCount, tickTimes } from './variation'

describe('Rotation', () => {
  it('never gives the same choice three times running', () => {
    const rotation = new Rotation<number>(
      [
        [0, 1],
        [1, 1],
        [2, 1],
      ],
      mulberry32(7),
    )
    const picks = Array.from({ length: 500 }, () => rotation.next())
    for (let i = 2; i < picks.length; i++) expect(picks[i] === picks[i - 1] && picks[i] === picks[i - 2]).toBe(false)
    // …and uses every choice.
    expect(new Set(picks)).toEqual(new Set([0, 1, 2]))
  })

  it('does not get stuck when one choice dominates', () => {
    const rotation = new Rotation<string>(
      [
        ['a', 100],
        ['b', 1],
      ],
      mulberry32(3),
    )
    const picks = Array.from({ length: 60 }, () => rotation.next())
    expect(picks.join('')).not.toContain('aaa')
  })
})

describe('counter ticks', () => {
  it('fall within the animation, in order, the last one at its end', () => {
    for (const curve of ['out', 'inOut'] as const) {
      const times = tickTimes(0.4, 8, curve)
      expect(times).toHaveLength(8)
      times.forEach((t, i) => i && expect(t).toBeGreaterThan(times[i - 1]))
      expect(times[0]).toBeGreaterThan(0)
      expect(times[7]).toBeCloseTo(0.4)
    }
  })

  it('bunch where the counter moves fastest', () => {
    // easeOutCubic is fastest at the start: the first half of the ticks come in well under half the time.
    expect(tickTimes(1, 10, 'out')[4]).toBeLessThan(0.25)
    // easeInOutCubic is fastest in the middle.
    const inOut = tickTimes(1, 10, 'inOut')
    expect(inOut[1] - inOut[0]).toBeGreaterThan(inOut[5] - inOut[4])
  })

  it('come one per ten points, between 3 and 12', () => {
    expect(tickCount(5)).toBe(3)
    expect(tickCount(60)).toBe(6)
    expect(tickCount(-60)).toBe(6)
    expect(tickCount(400)).toBe(12)
  })
})

describe('targetNote', () => {
  it('gives numbered slots descending notes, the first the highest', () => {
    expect(targetNote('slot:1', 0, 7)).toBeGreaterThan(targetNote('slot:2', 0, 7))
    expect(targetNote('slot2', 0, 7)).toBeGreaterThan(targetNote('slot3', 0, 7))
  })

  it('keeps any target in range, and the same target on the same note', () => {
    for (const id of ['dm', 'ghost', 'g12', 'grid', 'x']) {
      const n = targetNote(id, 2, 9)
      expect(n).toBeGreaterThanOrEqual(2)
      expect(n).toBeLessThanOrEqual(9)
      expect(targetNote(id, 2, 9)).toBe(n)
    }
  })
})
