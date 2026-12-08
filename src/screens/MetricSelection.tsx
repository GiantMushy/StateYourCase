// DM picks exactly two judging metrics (Unity MetricSelectionController + MetricDragHandler).
// Cards live at fixed "home" positions in the grid (an empty dashed field stays behind when
// one leaves) and jump to vote slot 1/2 by click or drag. Selections reset on every visit.
import { Fragment, useRef, useState } from 'react'
import { dragSounds, sfx } from '../audio'
import { keepsTopic, useGame } from '../game/store'
import type { Metric } from '../game/types'
import { METRIC_NAMES, useLang, useT } from '../i18n'
import { BackButton } from '../ui/BackButton'
import { Button3D } from '../ui/Button3D'
import { DragGhost } from '../ui/DragLayer'
import { dropTargetAt, toStagePoint, type DragPoint } from '../ui/drag'
import { EmptySlot } from '../ui/EmptySlot'
import { Img } from '../ui/Img'
import { Rect, type V2 } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { Text } from '../ui/Text'
import { CARD_SCALE, CARD_SIZE, MetricCard, MetricCardFace, type CaptionStyle } from './metric/MetricCard'
import { SlotStar } from './metric/SlotStar'

type Slots = readonly [Metric | null, Metric | null]

interface CardDef {
  metric: Metric
  home: V2
  caption: CaptionStyle
}

// Scene order = draw order. Caption margins differ per card in the scene. Every caption tops out
// at 150, so they all match unless a name is too long for its card (the scene's 1500 for
// Enthusiasm was a typo that only its long name hid; "Passion" grew far bigger than the rest).
// The minimum is 70, not the scene's 100, so long names fit on one line instead of breaking. The
// names are the party words (METRIC_NAMES: Funny, Creative, On Topic, Facts, Passion), not Unity's.
const CARDS: CardDef[] = [
  { metric: 'Comedy', home: [-210, -312], caption: { auto: [70, 150], margin: [28.578, 0, 31.436, 0] } },
  { metric: 'Creativity', home: [223, -312], caption: { auto: [70, 150], margin: [43.093, 0, 45.966, 0] } },
  { metric: 'OnTopic', home: [-210, -463], caption: { auto: [70, 150], margin: [40.22, 0, 45.966, 0] } },
  { metric: 'Factual', home: [223, -463], caption: { auto: [70, 150], margin: [54.299, 0, 48.583, 0] } },
  { metric: 'Enthusiasm', home: [6.5, -614], caption: { auto: [70, 150], margin: [40.009, 0, 42.867, 0] } },
]

const SLOT_POS: [V2, V2] = [
  [0, 95],
  [0, -89],
]

type DropId = 'slot0' | 'slot1' | 'grid'

// --- Slot rules (MetricSelectionController) ---------------------------------------------

/** OnMetricClicked: a slotted card returns to the grid; a grid card takes the first free slot. */
function clickMetric(slots: Slots, m: Metric): Slots {
  if (slots.includes(m)) return toGrid(slots, m)
  const free = slots.indexOf(null)
  if (free < 0) return slots
  const next: [Metric | null, Metric | null] = [...slots]
  next[free] = m
  return next
}

/**
 * PlaceMetricInSlot: dropping on its own slot is a no-op; dropping a slotted card on the
 * other occupied slot swaps them; dropping a grid card on an occupied slot sends the
 * occupant back to the grid.
 */
function placeInSlot(slots: Slots, m: Metric, idx: 0 | 1): Slots {
  const occupant = slots[idx]
  if (occupant === m) return slots
  const current = slots.indexOf(m)
  const next: [Metric | null, Metric | null] = [...slots]
  if (current >= 0) next[current] = null
  if (occupant !== null && current === 1 - idx) next[1 - idx] = occupant
  next[idx] = m
  return next
}

/** ReturnToGrid / MoveToGrid. */
function toGrid(slots: Slots, m: Metric): Slots {
  return slots.map((s) => (s === m ? null : s)) as unknown as Slots
}

// -----------------------------------------------------------------------------------------

interface DragState {
  metric: Metric
  x: number
  y: number
}

export function MetricSelection() {
  const t = useT()
  const lang = useLang()
  const setScreen = useGame((s) => s.setScreen)
  const sameTopic = useGame(keepsTopic)
  const setMetrics = useGame((s) => s.setMetrics)

  // OnEnable → ClearAllSelections: a fresh mount starts with both slots empty.
  const [slots, setSlots] = useState<Slots>([null, null])
  const [drag, setDrag] = useState<DragState | null>(null)
  const [hover, setHover] = useState<DropId | null>(null)
  const hoverRef = useRef<DropId | null>(null)
  const draggedRef = useRef<Metric | null>(null)
  const stageEl = useRef<Element | null>(null)

  const [sounds] = useState(dragSounds)
  const updateHover = (p: DragPoint) => {
    const id = dropTargetAt(p) as DropId | null
    hoverRef.current = id
    setHover(id)
    // The grid isn't a place of its own: only the slots tick.
    sounds.move(id === 'grid' ? null : id)
  }

  const onDragStart = (metric: Metric, p: DragPoint, el: Element) => {
    stageEl.current = el
    draggedRef.current = metric
    setDrag({ metric, ...toStagePoint(p, el) })
  }
  const onDragMove = (p: DragPoint) => {
    if (!stageEl.current) return
    const pt = toStagePoint(p, stageEl.current)
    setDrag((d) => d && { ...d, ...pt })
    updateHover(p)
  }
  const onDragEnd = () => {
    // Drop resolves against the target hovered on the last drag frame (Unity hoveredTarget).
    const target = hoverRef.current
    const metric = draggedRef.current
    draggedRef.current = null
    hoverRef.current = null
    setHover(null)
    setDrag(null)
    if (!metric) return
    if (target === 'slot0' || target === 'slot1') {
      const occupant = slots[target === 'slot0' ? 0 : 1]
      sounds.end(occupant !== null && occupant !== metric ? 'swap' : 'drop')
      setSlots((s) => placeInSlot(s, metric, target === 'slot0' ? 0 : 1))
    } else {
      sounds.end('back')
      if (target === 'grid') setSlots((s) => toGrid(s, metric))
    }
    // No target: ReturnToHome — the card simply snaps back to where its state says it is.
  }
  /** A tap: into the first free slot, or back out of its slot; nowhere to go is refused. */
  const tapMetric = (m: Metric) => {
    if (slots.includes(m)) sfx.drag.back()
    else if (slots.includes(null)) sfx.drag.drop()
    else sfx.denied()
    setSlots((s) => clickMetric(s, m))
  }

  /** Hovering a slot tints its empty placeholder, or the (other) card occupying it. */
  const hoveredSlot = hover === 'slot0' ? 0 : hover === 'slot1' ? 1 : -1
  const ready = slots[0] !== null && slots[1] !== null
  const dragCard = drag && CARDS.find((c) => c.metric === drag.metric)!

  return (
    <Screen>
      {/* The note comes first, so a DM reading the screen aloud learns they may keep the metrics
          to themselves before reading out the question (Unity: the question, then the note). */}
      <Text a={[0.5, 1, 0.5, 1]} pos={[0, -390]} size={[800, 200]} fontSize={70} color="#414141FF">
        {t('Metrics_share_note')}
      </Text>
      <Rect a={[0, 1, 1, 1]} pos={[0, -620]} size={[0, 199.49]}>
        <Img
          sprite={lang === 'is' ? 'Á hvaða forsendum verða leikmennirnir dæmdir_' : 'Which metrics will the players be judged on_'}
          preserve
        />
      </Rect>
      {/* The same star on both sides of both slots (Unity: "1" and "2", read as a ranking; both
          score alike), each centred 50 units out from the slot's edge: about 20 units between. */}
      {SLOT_POS.flatMap(([, y], i) =>
        [-1, 1].map((side) => <SlotStar key={`${i}${side}`} pos={[side * ((CARD_SIZE[0] * CARD_SCALE) / 2 + 50), y]} />),
      )}

      {/* Empty-slot placeholders (inactive while their slot is filled). */}
      {SLOT_POS.map((pos, i) =>
        slots[i] === null ? (
          <Rect key={i} pos={pos} size={CARD_SIZE} scale={CARD_SCALE} data-drop={`slot${i}`}>
            <EmptySlot hovered={hoveredSlot === i} />
          </Rect>
        ) : null,
      )}

      {/* MetricGridDropTarget: transparent catch-all behind the grid cards. */}
      <Rect pos={[3.63, -465.27]} size={[853.25, 468.55]} data-drop="grid" />

      {CARDS.map((c) => {
        const slot = slots.indexOf(c.metric)
        const isDragged = drag?.metric === c.metric
        return (
          <Fragment key={c.metric}>
            <Img pos={c.home} size={CARD_SIZE} scale={CARD_SCALE} sprite="EmptyField" />
            <MetricCard
              metric={c.metric}
              label={t(METRIC_NAMES[c.metric])}
              caption={c.caption}
              pos={slot >= 0 ? SLOT_POS[slot] : c.home}
              dropId={slot >= 0 ? `slot${slot}` : undefined}
              dragging={isDragged}
              displaced={slot >= 0 && slot === hoveredSlot && !isDragged}
              onClick={tapMetric}
              onDragStart={onDragStart}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
            />
          </Fragment>
        )
      })}

      {/* With Topic Rotation off, later rounds keep the topic: there is none to go back to. */}
      {!sameTopic && <BackButton onClick={() => setScreen('TopicSelection', 'back')} />}
      <Button3D
        pos={[0, -840]}
        size={[750, 200]}
        label={t('Next')}
        disabled={!ready}
        onClick={() => {
          setMetrics([slots[0]!, slots[1]!])
          setScreen('AssignPositions')
        }}
      />

      {drag && dragCard && (
        <DragGhost x={drag.x} y={drag.y} w={CARD_SIZE[0] * CARD_SCALE} h={CARD_SIZE[1] * CARD_SCALE}>
          <div style={{ position: 'absolute', left: 0, top: 0, width: CARD_SIZE[0], height: CARD_SIZE[1], transform: `scale(${CARD_SCALE})`, transformOrigin: '0 0' }}>
            <MetricCardFace label={t(METRIC_NAMES[dragCard.metric])} caption={dragCard.caption} />
          </div>
        </DragGhost>
      )}
    </Screen>
  )
}
