// For/Against assignment (Unity AssignPositionsController). Every visit re-randomises the
// stances, alternating from a coin-flipped first side so neighbouring groups oppose each
// other; each group card's swap button flips its own stance. With Topic Rotation off, later
// rounds keep last round's sides (the debate carries on) and there is no topic to go back to.
import { useLayoutEffect, useMemo, type CSSProperties } from 'react'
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

/**
 * Swap button. Unity had no transition here; it now presses like the topic shuffle button: the
 * dark frame stays put (so no gap opens against the card edge) while the face and icon sink.
 */
function SwapButton({ onClick }: { onClick: () => void }) {
  const { visual, handlers } = useButton({ onClick, sound: SWAP_SOUND })
  const down = visual === 'pressed'
  // The face squashes down onto its bottom edge and the icon rides with it: transforms, not sizes.
  const face: CSSProperties = { transformOrigin: 'bottom', transform: `scaleY(${down ? 1 - 13.285 / NAME_ROW_H : 1})`, transition: 'transform 0.1s linear' }
  const icon: CSSProperties = { position: 'absolute', inset: 0, transform: `translateY(${down ? 6.642 : 0}px)`, transition: 'transform 0.1s linear' }
  return (
    <Rect a={[1, 0, 1, 1]} pos={[-70.95, 0]} size={[141.91, 0]} {...handlers} style={{ cursor: 'pointer' }}>
      <Img a={STRETCH} sprite="Rectangle 96" color="#424242FF" sliced spritePpu={180} style={face} />
      <Img a={STRETCH} sprite={down ? 'Rectangle 97' : 'Rectangle 122'} color="#282828FF" sliced spritePpu={180} />
      <div style={icon}>
        <Img size={[125, 101]} scale={0.6} sprite="swap_icon" />
      </div>
    </Rect>
  )
}
