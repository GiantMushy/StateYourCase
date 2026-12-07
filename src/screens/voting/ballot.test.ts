import { produce } from 'immer'
import { describe, expect, it } from 'vitest'
import { clickCard, createBallot, isComplete, placeInSlot, returnToGrid, slotOf, type Ballot } from './ballot'

const run = (b: Ballot, fn: (d: Ballot) => void) => produce(b, fn)

describe('group voting ballot', () => {
  it('clicks fill the first free slot and toggle back to the grid', () => {
    let b = createBallot(4, false)
    b = run(b, (d) => clickCard(d, 'g2'))
    b = run(b, (d) => clickCard(d, 'g0'))
    expect(b.slots).toEqual(['g2', 'g0', null])
    b = run(b, (d) => clickCard(d, 'g2'))
    expect(b.slots).toEqual([null, 'g0', null])
    expect(isComplete(b)).toBe(false)
  })

  it('swaps between slots and displaces to the grid from the grid', () => {
    let b = createBallot(4, false)
    b = run(b, (d) => placeInSlot(d, 'g0', 1))
    b = run(b, (d) => placeInSlot(d, 'g1', 2))
    b = run(b, (d) => placeInSlot(d, 'g0', 2))
    expect(b.slots).toEqual(['g1', 'g0', null])
    b = run(b, (d) => placeInSlot(d, 'g2', 1))
    expect(b.slots).toEqual(['g2', 'g0', null])
  })

  it('with more cards than slots, nothing is filled in', () => {
    let b = createBallot(4, false)
    b = run(b, (d) => clickCard(d, 'g3'))
    b = run(b, (d) => clickCard(d, 'g1'))
    expect(b.slots).toEqual(['g3', 'g1', null])
    expect(b.auto).toBe(null)
  })
})

describe('last pick filled in (as many slots as cards)', () => {
  it('two cards: picking one puts the other in the second slot', () => {
    let b = createBallot(2, false)
    b = run(b, (d) => clickCard(d, 'g1'))
    expect(b.slots.slice(0, 2)).toEqual(['g1', 'g0'])
    expect(b.auto).toBe('g0')
    expect(b.moved).toEqual(['g0'])
    expect(isComplete(b)).toBe(true)
  })

  it('clicking either card sends both back to the grid', () => {
    for (const out of ['g1', 'g0']) {
      let b = createBallot(2, false)
      b = run(b, (d) => clickCard(d, 'g1'))
      b = run(b, (d) => clickCard(d, out))
      expect(b.slots).toEqual([null, null, null])
      expect(b.auto).toBe(null)
      // The card not clicked went back by itself.
      expect(b.moved).toEqual([out === 'g1' ? 'g0' : 'g1'])
    }
  })

  it('dragging one onto the other swaps them', () => {
    let b = createBallot(2, false)
    b = run(b, (d) => clickCard(d, 'g1'))
    b = run(b, (d) => placeInSlot(d, 'g1', 2))
    expect(b.slots.slice(0, 2)).toEqual(['g0', 'g1'])
    expect(isComplete(b)).toBe(true)
    // Still linked: taking either out empties both slots.
    b = run(b, (d) => returnToGrid(d, 'g1'))
    expect(b.slots).toEqual([null, null, null])
  })

  it('dropping a card on the second slot fills the first', () => {
    let b = createBallot(2, false)
    b = run(b, (d) => placeInSlot(d, 'g0', 2))
    expect(b.slots.slice(0, 2)).toEqual(['g1', 'g0'])
  })

  it('three cards: the third goes in after two picks, and comes out with either of its pair', () => {
    let b = createBallot(3, false)
    b = run(b, (d) => clickCard(d, 'g2'))
    expect(b.auto).toBe(null)
    b = run(b, (d) => clickCard(d, 'g0'))
    expect(b.slots).toEqual(['g2', 'g0', 'g1'])
    // Out with the card taken out...
    const a = run(b, (d) => clickCard(d, 'g2'))
    expect(a.slots).toEqual([null, 'g0', null])
    // ...or, taken out itself, with the voter's last pick (not straight back in).
    const c = run(b, (d) => clickCard(d, 'g1'))
    expect(c.slots).toEqual(['g2', null, null])
    expect(c.moved).toEqual(['g0'])
  })

  it("the DM's metric picks are never filled in", () => {
    let b = createBallot(2, true)
    b = run(b, (d) => clickCard(d, 'g0'))
    expect(b.slots.slice(0, 2)).toEqual(['g0', null])
    expect(b.auto).toBe(null)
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
