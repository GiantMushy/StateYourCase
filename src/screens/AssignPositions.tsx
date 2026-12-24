// For/Against assignment (Unity AssignPositionsController). Every visit re-randomises the
// stances, alternating from a coin-flipped first side so neighbouring groups oppose each
// other; each group card's swap button flips its own stance. With Topic Rotation off, later
// rounds keep last round's sides (the debate carries on) and there is no topic to go back to.
import { useLayoutEffect, useMemo } from 'react'
import { sfx } from '../audio'
import * as M from '../game/model'
import { isOn, keepsTopic, useGame } from '../game/store'
import type { Group, Player, Position } from '../game/types'
import { useLang, useT } from '../i18n'
import { BackButton } from '../ui/BackButton'
import { Button3D } from '../ui/Button3D'
import { Img } from '../ui/Img'
import { FrameLayers } from '../ui/GroupFrame'
import { Rect, STRETCH } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { LIP, LIP_SHADE, PRESS, RING, capTransition, cssColor, spriteUnit } from '../ui/slab'
import { useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { useButton } from '../ui/useButton'

const flip = (p: Position): Position => (p === 'For' ? 'Against' : 'For')

export function AssignPositions() {
  const t = useT()
  const lang = useLang()
  const game = useGame((s) => s.game)
  const update = useGame((s) => s.update)
  const setScreen = useGame((s) => s.setScreen)
  const startCorruptionSequence = useGame((s) => s.startCorruptionSequence)
  const metricsOn = useGame((s) => isOn(s.settings, 'metrics'))
  const sameTopic = useGame(keepsTopic)
  const { height } = useStage()

  // OnEnable → RandomlyAssignPositions (groups ordered by id).
  useLayoutEffect(() => {
    if (keepsTopic(useGame.getState())) return
    update((g) => {
      let current: Position = Math.random() > 0.5 ? 'For' : 'Against'
      for (const group of M.groupList(g)) {
        group.position = current
        current = flip(current)
      }
    })
  }, [update])

  const groups = useMemo(() => M.groupList(game).map((g) => ({ group: g, players: M.playersInGroup(game, g.id) })), [game])

  const swap = (id: number) =>
    update((g) => {
      g.groups[id].position = flip(g.groups[id].position)
    })

  return (
    <Screen>
      {/* Scroll View → Content: VerticalLayoutGroup pad top 300, spacing 70. Unity's Group List is a
          fixed 3000 tall (plus pad bottom 500), scrolling far past the last team; here the list is
          its real height and the bottom padding is half the screen, so the last team stops there. */}
      <div style={{ position: 'absolute', inset: 0, overflowX: 'hidden', overflowY: 'auto', scrollbarWidth: 'none' }}>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 300, paddingBottom: height / 2, gap: 70 }}>
          <Rect flow size={[974.27, 320.97]}>
            <Img a={STRETCH} size={[0, 74.84]} scale={0.8} sprite={lang === 'is' ? 'Úthluta hlutverkum' : 'Assign Positions'} preserve />
          </Rect>
          <Rect flow size={[878.87, 0]} style={{ height: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 50 }}>
            {groups.map(({ group, players }) => (
              <GroupCard key={group.id} group={group} players={players} positionLabel={t(group.position)} onSwap={() => swap(group.id)} />
            ))}
          </Rect>

          {/* Unity has it outside the scroll view; here it scrolls with the content. */}
          {(metricsOn || !sameTopic) && <BackButton onClick={() => setScreen(metricsOn ? 'MetricSelection' : 'TopicSelection', 'back')} />}
        </div>
      </div>

      <Button3D pos={[0, -750]} size={[750, 200]} label={t('Next')} onClick={startCorruptionSequence} />
    </Screen>
  )
}

const NAME_ROW_H = 100
const ROW_SPACING = 30
const PAD_BOTTOM = 40

/** "Group Position Prefab": header row (name, stance, swap) above one pill per player. */
function GroupCard({ group, players, positionLabel, onSwap }: { group: Group; players: Player[]; positionLabel: string; onSwap: () => void }) {
  // ContentSizeFitter (preferred height) over a VerticalLayoutGroup: pad bottom 40, spacing 30.
  const height = NAME_ROW_H + players.length * (ROW_SPACING + NAME_ROW_H) + PAD_BOTTOM
  return (
    <Rect flow size={[880, height]} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: ROW_SPACING }}>
      <FrameLayers />
      <Rect flow size={[879.61, NAME_ROW_H]}>
        {/* One line: a long name shrinks (Unity broke it mid-word onto a second line). */}
        <Text a={[0, 0, 0, 1]} pos={[217.97, 0]} size={[435.93, 0]} auto={[30, 55]} nowrap color="#282828FF" align="TopLeft" margin={[25.503, 19.224, 0, 0]}>
          {group.name}
        </Text>
        <SwapButton onClick={onSwap} />
        <Text a={[1, 0, 1, 1]} pos={[-359.87, 0]} size={[435.93, 0]} fontSize={65} color="#282828FF" align="TopRight" margin={[19.224, 19.224, 16.315, 0]}>
          {positionLabel}
        </Text>
      </Rect>
      {players.map((p) => (
        <Rect key={p.id} flow size={[700, NAME_ROW_H]}>
          <Img a={STRETCH} size={[-2, -2]} sprite="Button Background Default" color="#D9D9D9FF" sliced ppu={1.3} spritePpu={220} />
          <Img sprite="Button Border Pressed Default" color="#282828FF" sliced ppu={1.3} spritePpu={220} />
          {/* Clear of the pill's rounded ends, which a 12-letter name used to touch. */}
          <Text auto={[18, 72]} color="#282828FF" margin={[40, 0, 40, 0]}>
            {p.name}
          </Text>
        </Rect>
      ))}
    </Rect>
  )
}

/** The swap key: a deck-key press, then the sides swishing past each other. */
const SWAP_SOUND = { press: () => sfx.tick(), click: sfx.sideSwap }

/** Canvas units per sprite px, and the corner radius of Unity's key sprites (33 px). */
const KEY_UNIT = spriteUnit(180, 1)
const KEY_R = 33 * KEY_UNIT
/** Set in the card's top right corner: only that corner and the one across from it are round. */
const KEY_CORNERS = `0 ${KEY_R}px 0 ${KEY_R}px`
/** The key stands one lip above its socket, and sinks right down onto it. */
const KEY_LIP = LIP * KEY_UNIT
const KEY_EDGE = '#282828FF'
/** The socket: the outline's colour, darker round the bottom where it shows as the key's lip. */
const KEY_SOCKET = `linear-gradient(${cssColor(KEY_EDGE)} calc(100% - ${KEY_LIP + KEY_R}px), ${cssColor(KEY_EDGE, LIP_SHADE)} 0)`

/**
 * Swap button (Unity had no transition here): a raised key like the 3D buttons, whose face,
 * outline and icon sink together. It sits in a solid dark socket that shows as its lip while it is
 * up and as the gap above it while it is down, so the light card never shows through.
 */
function SwapButton({ onClick }: { onClick: () => void }) {
  const { visual, handlers } = useButton({ onClick, minPressMs: PRESS.ms, sound: SWAP_SOUND })
  const down = visual === 'pressed'
  return (
    <Rect a={[1, 0, 1, 1]} pos={[-70.95, 0]} size={[141.91, 0]} {...handlers} style={{ cursor: 'pointer' }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: KEY_CORNERS, background: KEY_SOCKET }} />
      <div
        data-cap=""
        style={{
          position: 'absolute',
          // A hair narrower than the socket: pixel rounding can't push it out past the card's edge.
          inset: `0 1px ${KEY_LIP}px`,
          boxSizing: 'border-box',
          border: `${RING * KEY_UNIT}px solid ${cssColor(KEY_EDGE)}`,
          borderRadius: KEY_CORNERS,
          // Under the border too: no seam between the face and its outline.
          background: cssColor('#424242FF'),
          transform: `translateY(${down ? KEY_LIP : 0}px)`,
          transition: capTransition(down),
          willChange: 'transform',
        }}
      >
        <Img size={[125, 101]} scale={0.6} sprite="swap_icon" />
      </div>
    </Rect>
  )
}
