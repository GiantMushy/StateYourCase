import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { clickCard, createBallot, isComplete, placeInSlot, returnToGrid, slotOf, type Ballot } from './ballot'

const run = (b: Ballot, fn: (d: Ballot) => void) => produce(b, fn)

describe('group voting ballot', () => {
  it('clicks fill the first free slot and toggle back to the grid', () => {
    let b = createBallot(3, false)
    b = run(b, (d) => clickCard(d, 'g2'))
    b = run(b, (d) => clickCard(d, 'g0'))
    expect(b.slots).toEqual(['g2', 'g0', null])
    b = run(b, (d) => clickCard(d, 'g2'))
    expect(b.slots).toEqual([null, 'g0', null])
    expect(isComplete(b)).toBe(false)
  })

  it('uses two slots when only two groups can be chosen', () => {
    let b = createBallot(2, false)
    b = run(b, (d) => clickCard(d, 'g0'))
    b = run(b, (d) => clickCard(d, 'g1'))
    expect(isComplete(b)).toBe(true)
  })

  it('swaps between slots and displaces to the grid from the grid', () => {
    let b = createBallot(3, false)
    b = run(b, (d) => placeInSlot(d, 'g0', 1))
    b = run(b, (d) => placeInSlot(d, 'g1', 2))
    b = run(b, (d) => placeInSlot(d, 'g0', 2))
    expect(b.slots).toEqual(['g1', 'g0', null])
    b = run(b, (d) => placeInSlot(d, 'g2', 1))
    expect(b.slots).toEqual(['g2', 'g0', null])
  })
})

describe('DM metric ballot', () => {
  it('spawns a clone when an original enters a slot so the group can fill both', () => {
    let b = createBallot(2, true)
    b = run(b, (d) => clickCard(d, 'g1'))
    const clone = b.cards.find((c) => c.isClone)!
    expect(clone.group).toBe(1)
    b = run(b, (d) => clickCard(d, clone.key))
    expect(b.slots.slice(0, 2)).toEqual(['g1', clone.key])
    expect(isComplete(b)).toBe(true)
  })

  it('removes the clone (even from a slot) when the original returns to the grid', () => {
    let b = createBallot(2, true)
    b = run(b, (d) => clickCard(d, 'g1'))
    const clone = b.cards.find((c) => c.isClone)!
    b = run(b, (d) => clickCard(d, clone.key))
    b = run(b, (d) => returnToGrid(d, 'g1'))
    expect(b.slots).toEqual([null, null, null])
    expect(b.cards.some((c) => c.isClone)).toBe(false)
  })

  it('keeps a clone displaced back to the grid as its group\'s card there', () => {
    let b = createBallot(2, true)
    b = run(b, (d) => clickCard(d, 'g0'))
    const clone = b.cards.find((c) => c.isClone)!
    b = run(b, (d) => placeInSlot(d, clone.key, 2))
    // Both of g0's cards are in slots: no third copy for a two-slot ballot.
    expect(b.cards.filter((c) => c.group === 0)).toHaveLength(2)
    b = run(b, (d) => placeInSlot(d, 'g1', 2))
    // Unity destroyed the displaced clone, so g0 had no card left in the grid.
    expect(b.cards.filter((c) => c.isClone).map((c) => c.group)).toEqual([0, 1])
    expect(b.slots[0]).toBe('g0')
    expect(b.slots[1]).toBe('g1')
  })

  it('a clone sent back to an empty grid stays as its group\'s card', () => {
    let b = createBallot(2, true)
    b = run(b, (d) => clickCard(d, 'g0'))
    const clone = b.cards.find((c) => c.isClone)!
    b = run(b, (d) => clickCard(d, clone.key))
    b = run(b, (d) => returnToGrid(d, clone.key))
    // g0 can be picked again for the free slot.
    b = run(b, (d) => clickCard(d, clone.key))
    expect(b.slots.slice(0, 2)).toEqual(['g0', clone.key])
  })

  it('destroys a clone sent back to a grid that already has its group\'s card', () => {
    let b = createBallot(4, true, 3)
    b = run(b, (d) => clickCard(d, 'g0'))
    const first = b.cards.find((c) => c.isClone)!
    b = run(b, (d) => clickCard(d, first.key))
    // g0 is in two slots and has a third card waiting in the grid.
    expect(b.cards.filter((c) => c.group === 0 && slotOf(b, c.key) < 0)).toHaveLength(1)
    b = run(b, (d) => returnToGrid(d, first.key))
    expect(b.cards.some((c) => c.key === first.key)).toBe(false)
    expect(b.cards.filter((c) => c.group === 0)).toHaveLength(2)
  })

  it('with Best Overall, one group can fill all three slots', () => {
    let b = createBallot(4, true, 3)
    for (let i = 0; i < 3; i++) {
      const card = b.cards.find((c) => c.group === 2 && slotOf(b, c.key) < 0)!
      b = run(b, (d) => clickCard(d, card.key))
    }
    expect(isComplete(b)).toBe(true)
    expect(b.slots.every((k) => b.cards.find((c) => c.key === k)?.group === 2)).toBe(true)
    // Three copies at most: none waits in the grid once all slots are taken.
    expect(b.cards.filter((c) => c.group === 2)).toHaveLength(3)
  })
})
