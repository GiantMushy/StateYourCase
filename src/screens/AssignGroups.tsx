// Drag-and-drop group assignment (Unity AssignGroupsController). A fixed Discussion Moderator
// slot, the debate groups (editable names, "Group N" placeholders), a ghost group at the
// bottom that becomes a real group when a card is dropped on it, and an unassigned area for
// players added since the last visit. The layout model lives in assignGroups/board.ts and is
// persisted in the store (Unity kept its built hierarchy between visits).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { dragSounds, sfx } from '../audio'
import { useGame } from '../game/store'
import { useLocalized, useT } from '../i18n'
import { FLY_STAGGER, flyHome } from '../shell/motion'
import { BackButton } from '../ui/BackButton'
import { Button3D } from '../ui/Button3D'
import { DragGhost } from '../ui/DragLayer'
import { dropTargetAt, toStagePoint, useDragGesture, type DragPoint } from '../ui/drag'
import { DashedFrame, FrameLayers, GROUP_FILL } from '../ui/GroupFrame'
import { Img } from '../ui/Img'
import { Rect, STRETCH } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { Text } from '../ui/Text'
import { useButton } from '../ui/useButton'
import {
  buildBoard,
  dropCard,
  effectiveName,
  hasDuplicateNames,
  isLayoutValid,
  rebuildBoard,
  shuffleBoard,
  shuffleSoloBoard,
  soloBoard,
  toLayout,
  wouldMakeTeam,
  type Board,
  type DropId,
} from './assignGroups/board'
import { TmpInput } from './startLocal/TmpInput'

const CARD_SIZE = [815.59, 134.12] as const
/** Keeps a card's name 50 units inside each end of its pill (left 5 + 50, right 50 − 27.8). */
const CARD_TEXT_MARGIN = [55, 0, 22.2, 0] as const
/**
 * A hovered drop target brightens its fill (Unity tinted the see-through frame's outline
 * #CCF2FF, AssignGroupsController.HighlightTint).
 */
const HOVER_FILL = '#E3F9F8FF'
/** The "new group" box at the bottom: a one-name group's height, less the card. */
const GHOST_SIZE = [880, 200] as const
const GROUP_NAME_LIMIT = 12
/** The group name field's text area (486.31 − 99.76 − 23.61 wide): a longer name is drawn smaller. */
const GROUP_NAME_TEXT_WIDTH = 486.31 - 99.76 - 23.61 - 2
/** How long the DM Shuffle refusal message stays up. */
const DROP_ERROR_MS = 2500

const playerIds = () => Object.keys(useGame.getState().game.players).map(Number)

export function AssignGroups() {
  const t = useT()
  const players = useGame((s) => s.game.players)
  const setScreen = useGame((s) => s.setScreen)
  const setGroupsLayout = useGame((s) => s.setGroupsLayout)
  const commitGroups = useGame((s) => s.commitGroups)
  const dmShuffle = useGame((s) => s.settings.dmShuffle)
  const header = useLocalized('Assign Groups', 'Úthluta Hópum')
  const label = (n: number) => t('GroupN', n)

  // OnEnable: first visit builds a fresh layout, later visits rebuild the saved one.
  const [board, setBoard] = useState<Board>(() => {
    const saved = useGame.getState().groupsLayout
    if (saved) return rebuildBoard(saved, playerIds())
    // DM Shuffle needs solo teams, so the first layout starts that way.
    const built = buildBoard(playerIds())
    return useGame.getState().settings.dmShuffle ? soloBoard(built, playerIds()) : built
  })
  useEffect(() => setGroupsLayout(toLayout(board)), [board, setGroupsLayout])

  const root = useRef<HTMLDivElement>(null)

  // Fresh builds (Shuffle / All Solo). Unity's cards jumped to their new groups and the list
  // scrolled back to the top (ForceLayoutRebuild); here the list stays where it is and each card
  // flies to its new place from where it was on screen.
  const flyFrom = useRef<Map<number, DOMRect> | null>(null)
  const cardEls = () => [...(root.current?.querySelectorAll<HTMLElement>('[data-pid]') ?? [])]
  const rebuild = (next: Board) => {
    flyFrom.current = new Map(cardEls().map((el) => [Number(el.dataset.pid), el.getBoundingClientRect()]))
    setBoard(next)
  }
  useLayoutEffect(() => {
    const from = flyFrom.current
    if (!from) return
    flyFrom.current = null
    const moves = cardEls().flatMap((el) => {
      const was = from.get(Number(el.dataset.pid))
      if (!was) return []
      const now = el.getBoundingClientRect()
      // Screen pixels → canvas units (the stage's zoom), from the card's own known width.
      const zoom = now.width / CARD_SIZE[0]
      const d = [(was.left - now.left) / zoom, (was.top - now.top) / zoom] as const
      return Math.hypot(...d) < 1 ? [] : [{ el, from: d, top: now.top }]
    })
    flyHome(moves.sort((a, b) => a.top - b.top))
    if (moves.length) sfx.riffle(moves.length, FLY_STAGGER)
  }, [board])

  // DM Shuffle refusal: a short message after a drop that would have made a multi-player team.
  const [dropError, setDropError] = useState(0)
  useEffect(() => {
    if (!dropError) return
    const id = setTimeout(() => setDropError(0), DROP_ERROR_MS)
    return () => clearTimeout(id)
  }, [dropError])

  // ---- drag & drop (DragHandle → OnCardDragUpdate / OnCardDrop)
  const [drag, setDrag] = useState<{ pid: number; x: number; y: number } | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [sounds] = useState(dragSounds)
  const stagePoint = (p: DragPoint) => toStagePoint(p, root.current!)
  const dragCallbacks = (pid: number) => ({
    onDragStart: (p: DragPoint) => setDrag({ pid, ...stagePoint(p) }),
    onDragMove: (p: DragPoint) => {
      setDrag({ pid, ...stagePoint(p) })
      const target = dropTargetAt(p)
      setHover(target)
      sounds.move(target)
    },
    onDragEnd: (p: DragPoint) => {
      const target = dropTargetAt(p) as DropId | null
      // With DM Shuffle on the card goes back where it came from.
      if (dmShuffle && wouldMakeTeam(board, pid, target)) {
        setDropError(Date.now())
        sfx.denied()
        sounds.end('back')
      } else {
        setBoard((b) => dropCard(b, pid, target))
        sounds.end(target ? 'drop' : 'back')
      }
      setDrag(null)
      setHover(null)
    },
  })

  const nameOf = (pid: number) => players[pid]?.name ?? ''
  const card = (pid: number) => <NameCard key={pid} pid={pid} name={nameOf(pid)} dragging={drag?.pid === pid} {...dragCallbacks(pid)} />

  const duplicate = hasDuplicateNames(board, label)
  const canStart = isLayoutValid(board) && !duplicate

  const setGroupName = (key: number, name: string) =>
    setBoard((b) =>
      b.ghost.key === key ? { ...b, ghost: { ...b.ghost, name } } : { ...b, groups: b.groups.map((g) => (g.key === key ? { ...g, name } : g)) },
    )

  const start = () => {
    // A one-player group with no typed name is named after its player.
    const names = board.groups.map((g, i) => (g.playerIds.length === 1 && !g.name.trim() ? nameOf(g.playerIds[0]) : effectiveName(g, label(i + 1))))
    commitGroups(toLayout(board), names)
  }

  return (
    <Screen>
      <div ref={root} style={{ position: 'absolute', inset: 0 }}>
        {/* Isolated: flying cards are raised over the group boxes, but stay under the Start button. */}
        <div className="scroll-y" style={{ position: 'absolute', inset: 0, isolation: 'isolate' }}>
          {/* Content: VerticalLayoutGroup pad top 300 / bottom 500, spacing 70, UpperCenter */}
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '300px 0 500px', gap: 70 }}>
            <Rect flow size={[900, 200]}>
              <Img sprite={header} preserve />
            </Rect>

            {duplicate && (
              <Text flow size={[836.9, 153.24]} fontSize={60} color="#FF2323FF">
                {t('Name_Input_Error')}
              </Text>
            )}

            {/* Shuffle Buttons: HorizontalLayoutGroup spacing 40, UpperCenter (labels aren't localized in Unity) */}
            <div style={{ width: 800, height: 150.83, flex: 'none', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', gap: 40 }}>
              <SmallButton label="Shuffle " onClick={() => rebuild(dmShuffle ? shuffleSoloBoard(playerIds()) : shuffleBoard(playerIds()))} />
              <SmallButton label="All Solo" onClick={() => rebuild(soloBoard(board, playerIds()))} />
            </div>

            {/* Group List: VerticalLayoutGroup spacing 50, UpperCenter */}
            <div style={{ width: 878.87, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 50 }}>
              <GroupFrame drop="dm" highlighted={hover === 'dm'}>
                <Text flow size={[498.17, 50]} fontSize={55} color="#282828FF" align="TopLeft" margin={[25.512, 4.784, 0, 0]}>
                  {t('DiscussionModerator')}
                </Text>
                {board.dm !== null ? card(board.dm) : <EmptySlot />}
              </GroupFrame>

              {board.groups.map((g, i) => (
                <GroupFrame key={g.key} drop={`g${g.key}`} highlighted={hover === `g${g.key}`}>
                  <GroupName value={g.name} placeholder={label(i + 1)} onChange={(v) => setGroupName(g.key, v)} />
                  {g.playerIds.map(card)}
                </GroupFrame>
              ))}

              {/* Drop a card here to start a new group (Unity: an empty frame with its own name field). */}
              <div key={board.ghost.key} data-drop="ghost" style={{ position: 'relative', width: GHOST_SIZE[0], height: GHOST_SIZE[1], flex: 'none' }}>
                <DashedFrame size={GHOST_SIZE} ppu={1.5} fill={hover === 'ghost' ? GROUP_FILL : undefined} />
              </div>
            </div>

            {/* Unassigned: no Image in Unity, so only its cards catch drops and it never highlights. */}
            <div
              data-drop="unassigned"
              style={{ width: 878.87, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 50, pointerEvents: 'none' }}
            >
              {board.unassigned.map(card)}
            </div>

            {/* Unity has it outside the scroll view; here it scrolls with the content. */}
            <BackButton onClick={() => setScreen('StartLocalGame', 'back')} />
          </div>
        </div>

        <Button3D pos={[0, -750]} size={[750, 200]} label={t('Start')} disabled={!canStart} onClick={start} />

        {dropError > 0 && (
          <Rect key={dropError} pos={[0, -555]} size={[880, 150]} className="toast-pop" style={{ pointerEvents: 'none' }}>
            <Img sprite="Button Background Default" color="#424242FF" sliced spritePpu={180} />
            <Img sprite="Button Border Pressed Default" color="#282828FF" sliced spritePpu={180} />
            <Text fontSize={58} auto={[36, 58]} color="#FFB0B0FF" margin={[45, 0, 45, 8]}>
              {t('DM_shuffle_drop_error')}
            </Text>
          </Rect>
        )}

        {drag && (
          <DragGhost x={drag.x} y={drag.y} w={CARD_SIZE[0]} h={CARD_SIZE[1]} opacity={0.7}>
            <CardVisual name={nameOf(drag.pid)} />
          </DragGhost>
        )}
      </div>
    </Screen>
  )
}

/** "Shuffle Players" / "Solo Players": Button Default at 350×143.63 (3D border 150 tall, top-anchored). */
function SmallButton({ label, onClick }: { label: string; onClick: () => void }) {
  // The flow box is the 150-tall 3D border; face/outline/text are re-expressed relative to it.
  return (
    <Button3D
      flow
      size={[350, 150]}
      spritePpu={140}
      outline={{ pos: [0, 5.685], size: [0, -11.37] }}
      textRect={{ pos: [0, 8.765], size: [0, -17.54] }}
      text={{ fontSize: 75, auto: undefined, margin: [0, 0, 0, 0] }}
      label={label}
      onClick={onClick}
    />
  )
}

/** "Group Prefab" / "Group Display Prefab": framed VerticalLayoutGroup (pad L2 R40 T2 B40, spacing 30, UpperLeft). */
function GroupFrame({ drop, highlighted, children }: { drop: DropId; highlighted: boolean; children: ReactNode }) {
  return (
    <div
      data-drop={drop}
      style={{
        position: 'relative',
        width: 880,
        flex: 'none',
        boxSizing: 'border-box',
        padding: '2px 40px 40px 2px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 30,
      }}
    >
      <FrameLayers ppu={1.5} fill={highlighted ? HOVER_FILL : GROUP_FILL} />
      {children}
    </div>
  )
}

/** "Group Name Container": name field + Edit button (which just focuses the field). */
function GroupName({ value, placeholder, onChange }: { value: string; placeholder: string; onChange: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const edit = useButton({ onClick: () => input.current?.focus(), sound: { click: sfx.tick } })
  return (
    <Rect flow size={[486.31, 100]}>
      <Img sprite="Rectangle 95" color="#282828FF" sliced spritePpu={180} />
      <Rect a={[1, 0, 1, 1]} pos={[-62.82, 0]} size={[121.52, 0]} {...edit.handlers} style={{ cursor: 'pointer' }}>
        <Img a={STRETCH} pos={[-0.36, 1.82]} size={[-10.73, -13.63]} sprite="Rectangle 7" color="#424242FF" sliced ppu={2} spritePpu={180} />
        <Img a={[1, 0.5, 1, 0.5]} pos={[-45.5, 0]} size={[76, 76]} scale={0.6} sprite="edit_icon" />
      </Rect>
      <Rect a={STRETCH} pos={[-45.12, 1.82]} size={[-99.76, -13.63]} onClick={(e) => {
          if (e.target !== input.current) input.current?.focus()
        }}>
        <Img sprite="Rectangle 7" color="#FFFFFFFF" sliced spritePpu={180} />
        <Rect a={STRETCH} pos={[1.81, -0.5]} size={[-23.61, -13]} style={{ overflow: 'hidden' }}>
          <TmpInput
            inputRef={input}
            fit={GROUP_NAME_TEXT_WIDTH}
            value={value}
            onChange={onChange}
            onEndEdit={() => {}}
            placeholder={placeholder}
            placeholderColor="#323232C8"
            fontSize={72}
            maxLength={GROUP_NAME_LIMIT}
          />
        </Rect>
      </Rect>
    </Rect>
  )
}

/** "Empty Input Field" placeholder shown in an empty DM slot. */
function EmptySlot() {
  return (
    <Rect flow size={[601.75, 100]}>
      <Img pos={[33.38, 0]} size={[535, 100]} sprite="Drag & Drop Empty" sliced spritePpu={200} />
    </Rect>
  )
}

/** "Name In Group Prefab Moveable" visuals (shared by the card and its drag ghost). */
function CardVisual({ name }: { name: string }) {
  return (
    <>
      <Img a={STRETCH} pos={[272.8, 0]} size={[-495.66, -10]} sprite="Button Background Square" color="#424242FF" sliced ppu={1.4} spritePpu={180} />
      <Img a={STRETCH} pos={[272.78, 0]} size={[-491.88, 0]} sprite="Button Border Pressed Square" color="#282828FF" sliced ppu={1.4} spritePpu={180} />
      <Img a={STRETCH} pos={[-22.02, 0]} size={[-154.79, -10]} sprite="Button Background Default" color="#D9D9D9FF" sliced ppu={1.1} spritePpu={180} />
      <Img a={STRETCH} pos={[-22.06, 0]} size={[-144.89, 0]} sprite="Button Border Pressed Default" color="#424242FF" sliced ppu={1.1} spritePpu={180} />
      {/* Unity's text box started 5 units outside the pill: kept clear of its rounded ends, a long
          name shrinks inside it (and a short one sits centred on the pill). */}
      <Text a={STRETCH} pos={[-38.42, 0]} size={[-177.61, 0]} fontSize={72} auto={[18, 72]} color="#414141FF" margin={CARD_TEXT_MARGIN}>
        {name}
      </Text>
      <Img a={[1, 0.5, 1, 0.5]} pos={[-45.4, 0]} size={[56.41, 102]} scale={0.7} sprite="drag_icon_0" />
    </>
  )
}

/** A draggable name card; while dragged it fades to 0.4 and a 0.7-alpha ghost follows the pointer. */
function NameCard({ pid, name, dragging, onDragStart, onDragMove, onDragEnd }: {
  /** Finds the card again after Shuffle / All Solo rebuilds the layout, so it can fly there. */
  pid: number
  name: string
  dragging: boolean
  onDragStart: (p: DragPoint) => void
  onDragMove: (p: DragPoint) => void
  onDragEnd: (p: DragPoint) => void
}) {
  const gesture = useDragGesture({ onDragStart, onDragMove, onDragEnd })
  return (
    <Rect
      flow
      size={CARD_SIZE}
      data-pid={pid}
      {...gesture}
      style={{ ...gesture.style, pointerEvents: 'auto', opacity: dragging ? 0.4 : 1, cursor: 'grab' }}
    >
      <CardVisual name={name} />
    </Rect>
  )
}
