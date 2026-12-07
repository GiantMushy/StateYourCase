// Pure slot bookkeeping for the Voting screen — a port of VotingController's OnGroupClicked /
// PlaceGroupInSlot / ReturnToGrid / MoveToSlot / MoveToGrid and the DM clone logic, which lets
// one group fill several of the DM's slots. Functions mutate an immer draft.
// Not in Unity: the DM may have three slots (Best Overall), so a clone entering a slot spawns
// another while the group could still fill one more; and a clone sent back to the grid stays
// there as the group's card unless the group already has one there (Unity destroyed it, leaving
// a group still in a slot with no card to pick it again).
// Also not in Unity: when a ranking ballot has as many slots as cards (a team ranking the other
// two or three, the DM ranking two or three teams), the last card goes into the last slot by
// itself. Taking either it or the voter's last pick out again sends both back to the grid.

export interface Card {
  /** React key; clones get a fresh key each time they are spawned (Unity Instantiate). */
  key: string
  /** Index into the screen's list of choosable groups (VotingDragHandler.slotIndex). */
  group: number
  isClone: boolean
}

export interface Ballot {
  /** Cards in sibling (draw) order: the originals, then clones in spawn order. */
  cards: Card[]
  /** slotOccupants: card key per vote slot, null = empty. */
  slots: (string | null)[]
  /** DM metric voting allows one group in several slots via clones. */
  dm: boolean
  maxSelections: number
  cloneSeq: number
  /** The card that went into the last free slot by itself (only one card was left), or null. */
  auto: string | null
  /** The card the voter last moved from the grid into a slot. */
  lastPick: string | null
  /** Cards the last action moved by itself (filled in or sent back), for the screen to animate. */
  moved: string[]
}

/** `dmSlots`: the DM's metric picks, 2 or (with Best Overall) 3. */
export function createBallot(choiceCount: number, dm: boolean, dmSlots: 2 | 3 = 2): Ballot {
  return {
    cards: Array.from({ length: choiceCount }, (_, i) => ({ key: `g${i}`, group: i, isClone: false })),
    slots: [null, null, null],
    dm,
    maxSelections: dm ? dmSlots : choiceCount <= 2 ? 2 : 3,
    cloneSeq: 0,
    auto: null,
    lastPick: null,
    moved: [],
  }
}

/** Every card must take a slot, so the last one has no choice left (never with the DM's clones). */
const isForced = (b: Ballot) => !b.dm && b.cards.length === b.maxSelections

const cardOf = (b: Ballot, key: string) => b.cards.find((c) => c.key === key)

/** Zero-based slot the card occupies, or -1 when it sits in the grid. */
export const slotOf = (b: Ballot, key: string) => b.slots.indexOf(key)

export const isComplete = (b: Ballot) => b.slots.slice(0, b.maxSelections).every((s) => s !== null)

function firstEmptySlot(b: Ballot) {
  for (let i = 0; i < b.maxSelections; i++) if (b.slots[i] === null) return i
  return -1
}

/** The group's cards that sit in the grid (not in a slot). */
const inGrid = (b: Ballot, group: number) => b.cards.filter((c) => c.group === group && slotOf(b, c.key) < 0)

/** After a card of the group took a slot: a fresh copy in the grid, while the group could fill another slot. */
function spawnClone(b: Ballot, group: number) {
  if (inGrid(b, group).length || b.cards.filter((c) => c.group === group).length >= b.maxSelections) return
  b.cards.push({ key: `clone${b.cloneSeq++}`, group, isClone: true })
}

function destroyClones(b: Ballot, group: number) {
  const clones = new Set(b.cards.filter((c) => c.isClone && c.group === group).map((c) => c.key))
  b.slots = b.slots.map((s) => (s !== null && clones.has(s) ? null : s))
  b.cards = b.cards.filter((c) => !clones.has(c.key))
}

function moveToSlot(b: Ballot, key: string, slot: number) {
  b.slots[slot] = key
  const card = cardOf(b, key)
  if (b.dm && card) spawnClone(b, card.group)
}

const unslot = (b: Ballot, key: string) => void (b.slots = b.slots.map((s) => (s === key ? null : s)))

function moveToGrid(b: Ballot, key: string) {
  unslot(b, key)
  // The automatic last pick only stands while the ballot is full: it goes back with the card
  // taken out, or (taken out itself) with the voter's last pick, so it isn't put straight back.
  const auto = b.auto
  if (auto !== null) {
    b.auto = null
    const inSlot = (k: string | null | undefined): k is string => !!k && k !== key && slotOf(b, k) >= 0
    const partner = auto !== key ? auto : inSlot(b.lastPick) ? b.lastPick : [...b.slots].reverse().find(inSlot)
    if (inSlot(partner)) {
      unslot(b, partner)
      b.moved.push(partner)
    }
  }
  const card = cardOf(b, key)
  if (!b.dm || !card) return
  // An original takes its clones with it; a clone returning to the grid is destroyed unless it
  // is now its group's only card there.
  if (!card.isClone) destroyClones(b, card.group)
  else if (inGrid(b, card.group).length > 1) b.cards = b.cards.filter((c) => c !== card)
}

/** A forced ballot with one free slot and one card left: that card takes the slot. */
function fillLast(b: Ballot) {
  if (!isForced(b) || b.auto !== null) return
  const empty = b.slots.slice(0, b.maxSelections).flatMap((s, i) => (s === null ? [i] : []))
  const left = b.cards.filter((c) => slotOf(b, c.key) < 0)
  if (empty.length !== 1 || left.length !== 1) return
  b.slots[empty[0]] = left[0].key
  b.auto = left[0].key
  b.moved.push(left[0].key)
}

/** Every voter action: what it moved by itself starts afresh, and the last slot may fill. */
function act(b: Ballot, action: () => void) {
  b.moved = []
  action()
  fillLast(b)
}

/** Short click: toggle between the grid and the topmost free slot. */
export function clickCard(b: Ballot, key: string) {
  act(b, () => {
    if (slotOf(b, key) >= 0) moveToGrid(b, key)
    else {
      const empty = firstEmptySlot(b)
      if (empty < 0) return
      moveToSlot(b, key, empty)
      b.lastPick = key
    }
  })
}

/**
 * Drop onto a 1-based slot. From another slot the occupant swaps into the vacated slot;
 * from the grid the occupant is displaced back to the grid.
 */
export function placeInSlot(b: Ballot, key: string, slotIndex: number) {
  act(b, () => {
    const idx = slotIndex - 1
    const current = slotOf(b, key)
    const occupant = b.slots[idx]
    if (occupant === key) return
    if (current >= 0) b.slots[current] = null
    if (occupant !== null) {
      if (current >= 0) moveToSlot(b, occupant, current)
      else moveToGrid(b, occupant)
    }
    moveToSlot(b, key, idx)
    if (current < 0) b.lastPick = key
  })
}

/** Dropped on the grid (or clicked out of its slot). */
export function returnToGrid(b: Ballot, key: string) {
  act(b, () => moveToGrid(b, key))
}
