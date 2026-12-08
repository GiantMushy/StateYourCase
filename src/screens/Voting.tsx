// "Cast your Votes" (Unity VotingController). Group phase: the voting group ranks the
// other groups into slots 1/2/3. When only the DM votes with Metrics off (Team Voting off, or
// two teams; not in Unity), the DM ranks every group the same way. DM phase: the DM picks a
// group for each of the two selected metrics (and, with Team Voting off and 4+ teams, a third
// pick: Best Overall); the same group may fill several slots, via clones that appear at the
// card's grid home. Cards are clicked (grid <-> first free slot) or dragged onto slots / the
// grid. Slot bookkeeping lives in voting/ballot.ts.
import { produce } from 'immer'
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { dragSounds, sfx } from '../audio'
import * as M from '../game/model'
import { useGame } from '../game/store'
import type { Metric } from '../game/types'
import { METRIC_NAMES, useLocalized, useT } from '../i18n'
import { flyHome } from '../shell/motion'
import { Button3D } from '../ui/Button3D'
import { DragGhost } from '../ui/DragLayer'
import { toStagePoint, useDragGesture, type DragPoint } from '../ui/drag'
import { EmptySlot } from '../ui/EmptySlot'
import { Img } from '../ui/Img'
import { Rect, STRETCH, type V2 } from '../ui/Rect'
import { ScriptLabel } from '../ui/ScriptLabel'
import { Screen } from '../ui/Screen'
import { EDGE_MARGIN, useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { useButton } from '../ui/useButton'
import { clickCard, createBallot, isComplete, placeInSlot, returnToGrid, slotOf, type Ballot, type Card } from './voting/ballot'

const CARD_SIZE: V2 = [664, 220]
const CARD_SCALE = 0.6
/** Vote slot anchors (= the "First/Second/Third Vote Empty" placeholders). */
const SLOT_POS: V2[] = [[166, 311], [166, 127], [166, -56]]
/** Grid homes of the six "Group N" buttons; holes stay when a card leaves. */
const HOME_POS: V2[] = [[-210, -312], [223, -312], [-210, -463], [223, -463], [-206, -614], [224, -611]]
/**
 * Seven groups (eight players, all solo, voted on by the DM; Unity had six buttons and left the
 * seventh out): four rows, a little closer and higher so the last clears Next, the seventh alone
 * in the middle.
 */
const HOME_POS_7: V2[] = [[-210, -230], [223, -230], [-210, -368], [223, -368], [-206, -506], [224, -506], [7, -644]]
/** The transparent grid drop area, for six and for seven cards. */
const GRID_AREA: Record<6 | 7, { pos: V2; size: V2 }> = {
  6: { pos: [10.81, -470.24], size: [885.63, 496.48] },
  7: { pos: [10.81, -437], size: [885.63, 560] },
}
/** Per-button scene values (clones copy their original's). Group 1's image is authored slightly grey. */
const CAPTION_MARGINS: (readonly [number, number, number, number])[] = [
  [17.38, 0, 24.332, 0],
  [20.856, 0, 20.856, 0],
  [27.808, 0, 27.808, 0],
  [24.332, 0, 34.76, 0],
  [24.332, 0, 27.808, 0],
  [24.332, 0, 27.808, 0],
  [24.332, 0, 27.808, 0],
]
const CARD_COLORS = ['#F5F5F5FF', '#FFFFFFFF', '#FFFFFFFF', '#FFFFFFFF', '#FFFFFFFF', '#FFFFFFFF', '#FFFFFFFF']
/** Where each of the DM's labels sits (beside slots 1, 2 and 3). */
const LABEL_Y = [312, 128, -56]
/** VotingDragHandler.DisplacedTint and VotingSlotDropTarget.SlotHoverTint. */
const DISPLACED_TINT = '#D1D1D1FF'
/** Default ColorTint block on the card buttons. */
const HIGHLIGHTED = 0xf5 / 255
const PRESSED = 0xc8 / 255

/** Unity's centre for the DM's metric labels, and the least space between a label and its slot. */
const LABEL_X = -266
const LABEL_GAP = 30
const SLOT_HALF_WIDTH = (CARD_SIZE[0] * CARD_SCALE) / 2

/**
 * The DM's label + slot rows on a canvas `width` wide, for labels up to `labelWidth` wide at full
 * size. They keep Unity's places while the label clears the left margin. A longer label (or a
 * narrower screen) moves both rows right, just far enough and never past the right margin; if
 * the label still doesn't fit, it is centred in all the room between the margin and its slot and
 * shrinks to that.
 */
function metricRows(width: number, labelWidth: number) {
  const left = -width / 2 + EDGE_MARGIN
  const room = Math.max(0, width / 2 - EDGE_MARGIN - (SLOT_POS[0][0] + SLOT_HALF_WIDTH))
  const shift = Math.min(room, Math.max(0, left - (LABEL_X - labelWidth / 2)))
  const right = SLOT_POS[0][0] - SLOT_HALF_WIDTH + shift - LABEL_GAP
  const x = LABEL_X + shift
  const maxWidth = Math.max(0, right - left)
  const fits = x - labelWidth / 2 >= left && x + labelWidth / 2 <= right
  return { shift, x: fits ? x : (left + right) / 2, maxWidth }
}

/**
 * Metric name (or Best Overall) beside a DM slot, in the lettering of Unity's English-only word art
 * ("Comedy", "Creative", …), so it follows the language. Unity squeezed whichever word was chosen
 * into a fixed per-slot box (stretching it); here every word has the same letter size unless it
 * has to shrink to fit (see `metricRows`).
 */
function MetricLabel({ text, x, y, maxWidth, onMeasure }: { text: string; x: number; y: number; maxWidth: number; onMeasure: (w: number) => void }) {
  return <ScriptLabel text={text} pos={[x, y]} maxWidth={maxWidth} onMeasure={onMeasure} />
}

/** Card visuals: background (the ColorTint target), caption, then the border on top. */
function CardVisual({ index, name, color, brightness = 1 }: { index: number; name: string; color: string; brightness?: number }) {
  return (
    <>
      <Img
        sprite="Button Background Default"
        color={color}
        sliced
        spritePpu={180}
        style={{ filter: brightness < 1 ? `brightness(${brightness})` : undefined, transition: 'filter 0.1s linear' }}
      />
      {/* Down to 60 (Unity 110), so a 12-letter name shrinks onto one line instead of splitting. */}
      <Text fontSize={170} auto={[60, 170]} color="#323232FF" margin={CAPTION_MARGINS[index]}>
        {name}
      </Text>
      <Img sprite="Button Border Pressed Default" color="#282828FF" sliced spritePpu={180} />
    </>
  )
}

/**
 * Topmost drop target under the pointer, ignoring the dragged card itself (Unity sets its
 * CanvasGroup.blocksRaycasts = false) and the ghost. Grid cards carry no target, so the
 * Grid Area beneath them is found instead, matching VotingDragHandler's two-pass raycast.
 */
function dropTargetUnder(p: DragPoint, dragKey: string): string | null {
  for (const el of document.elementsFromPoint(p.clientX, p.clientY)) {
    if (el.closest('[data-drag-ghost]') || el.closest(`[data-card="${dragKey}"]`)) continue
    const target = el.closest<HTMLElement>('[data-drop]')
    if (target) return target.dataset.drop ?? null
  }
  return null
}

function VoteCard({ card, name, pos, slot, displaced, dragging, onClick, onDragMove, onDragEnd }: {
  card: Card
  name: string
  pos: V2
  slot: number
  displaced: boolean
  dragging: boolean
  onClick: () => void
  onDragMove: (p: DragPoint) => void
  onDragEnd: (p: DragPoint) => void
}) {
  const gesture = useDragGesture({ onClick, onDragStart: onDragMove, onDragMove, onDragEnd })
  // The card is also a Unity ColorTint Button (no onClick): hover / pressed brightness only.
  const { visual, handlers: tint } = useButton({})
  const brightness = dragging ? 1 : visual === 'pressed' ? PRESSED : visual === 'highlighted' ? HIGHLIGHTED : 1
  const both = (a: (e: PointerEvent) => void, b: (e: PointerEvent) => void) => (e: PointerEvent) => {
    a(e)
    b(e)
  }

  return (
    <Rect
      data-card={card.key}
      // A card sitting in a slot is itself a drop target for that slot (VotingSlotDropProxy).
      data-drop={slot >= 0 ? `slot:${slot + 1}` : undefined}
      pos={pos}
      size={CARD_SIZE}
      scale={CARD_SCALE}
      onPointerEnter={tint.onPointerEnter}
      onPointerLeave={tint.onPointerLeave}
      onPointerDown={both(tint.onPointerDown, gesture.onPointerDown)}
      onPointerMove={both(tint.onPointerMove, gesture.onPointerMove)}
      onPointerUp={both(tint.onPointerUp, gesture.onPointerUp)}
      onPointerCancel={both(tint.onPointerCancel, gesture.onPointerCancel)}
      style={{ ...gesture.style, cursor: 'pointer', opacity: dragging ? 0.4 : 1 }}
    >
      <CardVisual index={card.group} name={name} color={displaced ? DISPLACED_TINT : CARD_COLORS[card.group]} brightness={brightness} />
    </Rect>
  )
}

export function Voting() {
  const t = useT()
  const game = useGame((s) => s.game)
  const isDM = useGame((s) => s.isDMMetricVoting)
  const dmSlots = useGame((s) => s.dmMetricSlots)
  const dmRanks = useGame((s) => s.isDMRankVoting)
  const votingGroupId = useGame((s) => s.votingGroupOrder[s.votingGroupIndex])
  const submitGroupBallot = useGame((s) => s.submitGroupBallot)
  const submitMetricBallot = useGame((s) => s.submitMetricBallot)
  const submitDMRankBallot = useGame((s) => s.submitDMRankBallot)
  const header = useLocalized('Cast your Votes', 'Greiddu atkvæðið þitt')

  // SetupUI (OnEnable): groups by id, minus the voting group itself (the DM votes on them all), at
  // most seven buttons.
  const [choices] = useState(() =>
    M.groupList(game)
      .filter((g) => isDM || dmRanks || g.id !== votingGroupId)
      .slice(0, HOME_POS_7.length),
  )
  const homes = choices.length > HOME_POS.length ? HOME_POS_7 : HOME_POS
  const gridArea = GRID_AREA[choices.length > HOME_POS.length ? 7 : 6]
  const [ballot, setBallot] = useState<Ballot>(() => createBallot(choices.length, isDM, dmSlots))
  const [drag, setDrag] = useState<{ key: string; x: number; y: number } | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const update = (fn: (b: Ballot) => void) => setBallot((b) => produce(b, fn))

  const [sounds] = useState(dragSounds)
  const moveDrag = (key: string, p: DragPoint) => {
    const sp = toStagePoint(p, rootRef.current!)
    setDrag({ key, x: sp.x, y: sp.y })
    const target = dropTargetUnder(p, key)
    setHover(target)
    // The grid isn't a place of its own: only the slots tick.
    sounds.move(target === 'grid' ? null : target)
  }
  const endDrag = (key: string, p: DragPoint) => {
    const target = dropTargetUnder(p, key)
    setDrag(null)
    setHover(null)
    // No target = ReturnToHome: the card simply snaps back to its logical position.
    if (target?.startsWith('slot:')) {
      const occupant = ballot.slots[Number(target.slice(5)) - 1]
      sounds.end(occupant !== null && occupant !== key ? 'swap' : 'drop')
      update((b) => placeInSlot(b, key, Number(target.slice(5))))
    } else {
      sounds.end('back')
      if (target === 'grid') update((b) => returnToGrid(b, key))
    }
  }
  /** A tap: into the first free slot, or back out of its slot; nowhere to go is refused. */
  const tapCard = (key: string) => {
    if (slotOf(ballot, key) >= 0) sfx.drag.back()
    else if (ballot.slots.slice(0, ballot.maxSelections).includes(null)) sfx.drag.drop()
    else sfx.denied()
    update((b) => clickCard(b, key))
  }

  const next = () => {
    const ids = ballot.slots
      .slice(0, ballot.maxSelections)
      .map((key) => ballot.cards.find((c) => c.key === key))
      .filter((c): c is Card => !!c)
      .map((c) => choices[c.group].id)
    if (isDM) submitMetricBallot(ids)
    else if (dmRanks) submitDMRankBallot(ids)
    else submitGroupBallot(ids)
  }

  const metrics = game.selectedMetrics
  const labels = isDM
    ? [...metrics.slice(0, 2).map((m: Metric) => t(METRIC_NAMES[m])), ...(dmSlots === 3 ? [t('Vote_best_overall')] : [])]
    : []
  // The DM's rows make room for the widest label (full-size widths, measured).
  const { width } = useStage()
  const [labelWidths, setLabelWidths] = useState([0, 0, 0])
  const measured = (i: number) => (w: number) => setLabelWidths((ws) => (ws[i] === w ? ws : ws.map((v, j) => (j === i ? w : v))))
  const rows = metricRows(width, Math.max(...labelWidths))
  const slotPos = (i: number): V2 => [SLOT_POS[i][0] + (isDM ? rows.shift : 0), SLOT_POS[i][1]]
  const hoveredSlot = hover?.startsWith('slot:') ? Number(hover.slice(5)) - 1 : -1

  // A card the ballot moved by itself (the last pick filled in, or sent back with the voter's)
  // glides there, so the voter sees it go; the card they moved snaps as in Unity.
  const shown = useRef(ballot)
  useLayoutEffect(() => {
    const was = shown.current
    shown.current = ballot
    if (was === ballot || !ballot.moved.length) return
    const posIn = (b: Ballot, card: Card) => {
      const slot = slotOf(b, card.key)
      return slot >= 0 ? slotPos(slot) : homes[card.group]
    }
    // A last pick filled in lands in its slot about a fifth of a second later. (One sent back goes
    // with the voter's own card, which already made its sound.)
    if (ballot.moved.some((key) => slotOf(ballot, key) >= 0)) sfx.drag.autoFill(0.22)
    flyHome(
      ballot.moved.flatMap((key) => {
        const card = ballot.cards.find((c) => c.key === key)
        const el = rootRef.current?.querySelector<HTMLElement>(`[data-card="${key}"]`)
        if (!card || !el) return []
        const [[x0, y0], [x1, y1]] = [posIn(was, card), posIn(ballot, card)]
        // Unity's y is up; the offset is the page's (down).
        return [{ el, from: [x0 - x1, y1 - y0] as [number, number] }]
      }),
    )
    // Only a new ballot moves cards; slot positions are read as they are now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ballot])
  const draggedCard = drag && ballot.cards.find((c) => c.key === drag.key)

  return (
    <Screen>
      <Rect a={STRETCH} ref={rootRef}>
        <Rect pos={[0, 658.64]} size={[1398.4, 483.17]} scale={0.7}>
          <Img sprite={header} preserve />
        </Rect>

        {!isDM && (
          <>
            <Img pos={[-140, 312]} size={[106, 208]} scale={0.6} sprite="1 2 3 4 5_0" />
            <Img pos={[-140, 128]} size={[152, 213]} scale={0.6} sprite="1 2 3 4 5_1" />
            {choices.length > 2 && <Img pos={[-140, -52.5]} size={[152, 213]} scale={0.6} sprite="1 2 3 4 5_2" />}
          </>
        )}
        {labels.map((text, i) => (
          <MetricLabel key={i} text={text} x={rows.x} y={LABEL_Y[i]} maxWidth={rows.maxWidth} onMeasure={measured(i)} />
        ))}

        {/* Transparent raycast target: dropping here returns a card to the grid. */}
        <Rect data-drop="grid" pos={gridArea.pos} size={gridArea.size} />

        {/* Empty-slot placeholders (also the slot drop targets), shown while vacant. */}
        {SLOT_POS.slice(0, ballot.maxSelections).map(
          (_, i) =>
            ballot.slots[i] === null && (
              <Rect key={i} data-drop={`slot:${i + 1}`} pos={slotPos(i)} size={CARD_SIZE} scale={CARD_SCALE}>
                <EmptySlot hovered={hoveredSlot === i} />
              </Rect>
            ),
        )}

        {ballot.cards.map((card) => {
          const slot = slotOf(ballot, card.key)
          return (
            <VoteCard
              key={card.key}
              card={card}
              name={choices[card.group].name}
              pos={slot >= 0 ? slotPos(slot) : homes[card.group]}
              slot={slot}
              displaced={drag !== null && drag.key !== card.key && slot >= 0 && slot === hoveredSlot}
              dragging={drag?.key === card.key}
              onClick={() => tapCard(card.key)}
              onDragMove={(p) => moveDrag(card.key, p)}
              onDragEnd={(p) => endDrag(card.key, p)}
            />
          )
        })}

        <Button3D pos={[0, -840]} size={[750, 200]} label={t('Next')} disabled={!isComplete(ballot)} onClick={next} />
      </Rect>

      {drag && draggedCard && (
        <DragGhost x={drag.x} y={drag.y} w={CARD_SIZE[0] * CARD_SCALE} h={CARD_SIZE[1] * CARD_SCALE}>
          <Rect size={CARD_SIZE} scale={CARD_SCALE}>
            <CardVisual index={draggedCard.group} name={choices[draggedCard.group].name} color={CARD_COLORS[draggedCard.group]} />
          </Rect>
        </DragGhost>
      )}
    </Screen>
  )
}
