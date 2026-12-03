// "Debate Time" — the DM's screen while groups present (Unity DMDisplayController). One
// vertical ScrollRect holds the topic, a cassette deck (the timer, with the presenting group as
// the loaded tape), the turn-order tape rack and a three-panel objective area
// (Accusation | Active | Inactive) switched by icon tabs.
// Ending a turn (Stop, or the timer reaching 0) ejects the tape and drops in the next group's;
// after the last group the deck is left empty and locked, and Next leads on to the objections
// (Accusations), once the DM confirms every completed corruption is marked, then voting.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CONFIG } from '../game/config'
import * as M from '../game/model'
import { useGame } from '../game/store'
import type { Corruption, CorruptionType, Player } from '../game/types'
import { useLang, useT } from '../i18n'
import { clamp01, easeInCubic, easeInOutCubic, easeOutCubic, lerp, tween } from '../ui/anim'
import { Button3D } from '../ui/Button3D'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Img } from '../ui/Img'
import { Rect, STRETCH } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { AccusationPanel } from './dm/AccusationPanel'
import { Cassette, CASSETTE_H, CASSETTE_W, type CassetteProps } from './dm/Cassette'
import { CassetteDeck, DECK_H, DECK_W } from './dm/CassetteDeck'
import { NoCorruptionsCard, ObjectiveCard } from './dm/ObjectiveCard'
import { ObjectiveTabs, type ObjectiveTab } from './dm/ObjectiveTabs'
import { formatTime, type TimerState } from './dm/timer'
import { TapeRack } from './dm/TapeRack'
import { useSettle } from './dm/useSettle'

/** Tape swap (eject → pull out → slide in → drop), and the counter rewind over it. */
const SWAP_DURATION = 0.9
/** How far a tape travels sideways to leave/enter the screen. */
const SWAP_DISTANCE = 1150
/** How high a tape is held above the well while it's out. */
const LIFT = 44
const easeOutBack = (u: number) => 1 + 2.4 * Math.pow(u - 1, 3) + 1.4 * Math.pow(u - 1, 2)
/** Topic box: Unity's fixed size is the maximum; header height, text margins and padding. */
const TOPIC_MAX_H = 541.18
const TOPIC_HEADER_H = 125.5
const TOPIC_MARGIN_X = 34.824 + 31.922
const TOPIC_PAD_BOTTOM = 10.157
const TOPIC_PAD_Y = 50

/** Inspector objectivesSlideOffset / objectivesSlideSpeed. */
const TRACK_OFFSET: Record<ObjectiveTab, number> = { Accusation: 1000, Active: 0, Inactive: -1000 }
const TRACK_SPEED = 8

/** Cards read Speech, then Betrayal, then Interruption (EnforceCardOrder). */
const TYPE_ORDER: Partial<Record<CorruptionType, number>> = { Speech: 0, Betrayal: 1, Interruption: 2 }

interface ObjectiveEntry {
  player: Player
  corruption: Corruption
}

export function DMDisplay() {
  const t = useT()
  const lang = useLang()
  const game = useGame((s) => s.game)
  const startVotingSequence = useGame((s) => s.startVotingSequence)
  const finishDebate = useGame((s) => s.finishDebate)
  const corruptionsOn = useGame((s) => s.settings.corruptions)

  // OnEnable snapshot: group turn order by id. Back from the objections, every group has spoken.
  const [groups] = useState(() => M.groupList(useGame.getState().game))
  const [debateDone] = useState(() => useGame.getState().debateDone)
  const [groupIndex, setGroupIndex] = useState(() => (debateDone ? groups.length : 0))
  const [tab, setTab] = useState<ObjectiveTab>('Active')
  const trackX = useSettle(TRACK_OFFSET[tab], TRACK_SPEED)

  // ---------------------------------------------------------------- timer + group turns

  const [timerState, setTimerState] = useState<TimerState>(debateDone ? 'AllGroupsDone' : 'Stopped')
  const [time, setTime] = useState(() => formatTime(CONFIG.timerDuration))
  const remaining = useRef<number>(CONFIG.timerDuration)
  const showTime = (seconds: number) => {
    remaining.current = seconds
    setTime(formatTime(seconds))
  }

  /**
   * Non-null while tapes are swapped (Unity isTransitioning): the loaded tape ejects and leaves,
   * the next group's tape (if any) drops in, and the counter rewinds to full meanwhile.
   */
  const [swap, setSwap] = useState<{ to: number | null; t: number } | null>(null)
  const cancelSwap = useRef<(() => void) | null>(null)
  useEffect(() => () => cancelSwap.current?.(), [])
  // The deck dips as a tape lands in it.
  const deckRef = useRef<HTMLDivElement>(null)
  // On a window wider than the canvas (pillarboxed: the iOS app, iPad) the screen reaches into the
  // side bands (App: bleedX), so a swapped tape leaves at the window's edge, not the canvas's.
  const { width, viewWidth } = useStage()
  const band = Math.max(0, (viewWidth - width) / 2)
  // Where the window is too wide for a tape to get out of sight (iPad), it fades as it goes.
  const fades = SWAP_DISTANCE < width / 2 + band + CASSETTE_W / 2
  const [landed, setLanded] = useState(0)
  useEffect(() => {
    if (landed) deckRef.current?.animate([{ translate: '0 0' }, { translate: '0 10px' }, { translate: '0 0' }], { duration: 180, easing: 'ease-out' })
  }, [landed])

  const swapTo = (to: number | null) => {
    setTimerState(to === null ? 'AllGroupsDone' : 'Stopped')
    const from = remaining.current
    setSwap({ to, t: 0 })
    cancelSwap.current = tween(
      SWAP_DURATION,
      (raw) => {
        const u = clamp01(raw)
        setSwap({ to, t: u })
        if (to !== null) showTime(lerp(from, CONFIG.timerDuration, easeInOutCubic(u)))
      },
      () => {
        cancelSwap.current = null
        if (to !== null) {
          showTime(CONFIG.timerDuration)
          setLanded((n) => n + 1)
        }
        setGroupIndex(to ?? groups.length)
        setSwap(null)
      },
    )
  }

  const advanceToNextGroup = () => {
    const next = groupIndex + 1
    swapTo(next < groups.length ? next : null)
  }
  const advanceRef = useRef(advanceToNextGroup)
  advanceRef.current = advanceToNextGroup

  // TimerCountdown: driven by real elapsed time, so it stays accurate across dropped frames
  // and background tabs (Unity clamps deltaTime; a wall-clock timer shouldn't).
  useEffect(() => {
    if (timerState !== 'Running') return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000
      last = now
      showTime(Math.max(0, remaining.current - dt))
      if (remaining.current <= 0) return advanceRef.current()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [timerState])

  const onPlay = () => {
    if (swap) return
    if (timerState === 'Stopped' || timerState === 'Paused') setTimerState('Running')
  }
  const onPause = () => {
    if (swap || timerState !== 'Running') return
    setTimerState('Paused')
  }
  const onStop = () => {
    if (swap) return
    if (timerState === 'Running' || timerState === 'Paused') advanceToNextGroup()
  }

  // ---------------------------------------------------------------- objectives

  const currentGroupId = groups[groupIndex]?.id ?? -1
  const entries: ObjectiveEntry[] = M.nonDmPlayers(game)
    .map((player) => ({ player, corruption: M.corruptionOf(game, player.id) }))
    .filter((e): e is ObjectiveEntry => !!e.corruption && TYPE_ORDER[e.corruption.type] !== undefined)
    .sort(
      (a, b) =>
        TYPE_ORDER[a.corruption.type]! - TYPE_ORDER[b.corruption.type]! ||
        a.player.groupId - b.player.groupId ||
        a.player.id - b.player.id,
    )
  // Speech and Betrayal are judged during the player's own group's turn; Interruptions
  // during the other groups' turns.
  const isActive = ({ player, corruption }: ObjectiveEntry) =>
    corruption.type === 'Interruption' ? player.groupId !== currentGroupId : player.groupId === currentGroupId
  const active = entries.filter(isActive)
  const inactive = entries.filter((e) => !isActive(e))

  // ---------------------------------------------------------------- end of the debate

  // Next: with corruptions in play, the DM confirms they're all marked, then takes the
  // objections (Accusations) before the voting. With Corruptions off, straight to voting.
  const [checking, setChecking] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const onNext = () => {
    if (!corruptionsOn) startVotingSequence()
    else if (entries.length) setChecking(true)
    else finishDebate()
  }
  // After the dialog has closed (committed), so the leaving screen's snapshot doesn't carry it.
  useEffect(() => {
    if (finishing) finishDebate()
  }, [finishing, finishDebate])

  // ---------------------------------------------------------------- render

  const topic = game.currentTopic
  const isVersus = topic?.type !== 'Scenarios'
  const topicText = topic ? (lang === 'is' && topic.descriptionIs ? topic.descriptionIs : topic.description) : 'No topic selected.'

  // The topic box hugs its text (plus padding), up to the Unity size.
  const topicRef = useRef<HTMLDivElement>(null)
  const topicMeasureRef = useRef<HTMLDivElement>(null)
  const [topicH, setTopicH] = useState(TOPIC_MAX_H)
  useLayoutEffect(() => {
    const fit = () => {
      const box = topicRef.current
      const text = topicMeasureRef.current
      if (!box || !text || !box.offsetWidth) return
      // Ratio to the known box width, so the result is in canvas units whatever the zoom.
      const textH = (text.offsetHeight * 850) / box.offsetWidth
      setTopicH(Math.min(TOPIC_MAX_H, TOPIC_HEADER_H + TOPIC_PAD_Y * 2 + textH + TOPIC_PAD_BOTTOM))
    }
    fit()
    let live = true
    document.fonts?.ready.then(() => live && fit())
    return () => {
      live = false
    }
  }, [topicText])

  const playersOf = (groupId: number) => M.playersInGroup(game, groupId)
  const current = groups[groupIndex]
  const incoming = swap?.to != null ? groups[swap.to] : undefined
  const u = swap?.t ?? 0
  // Outgoing tape: pops up out of the well, then is pulled off to the left.
  const lift = easeOutBack(clamp01(u / 0.28))
  const exit = easeInCubic(clamp01((u - 0.22) / 0.4))
  // Incoming tape: slides in from the right held above the well, then drops into it.
  const enter = easeOutCubic(clamp01((u - 0.4) / 0.38))
  const drop = easeInCubic(clamp01((u - 0.8) / 0.2))

  return (
    <Screen>
      <div className="scroll-y" style={{ position: 'absolute', top: 0, bottom: 0, left: -band, right: -band }}>
        {/* Content: VerticalLayoutGroup padding top 150 / bottom 300, spacing 40, upper centre; padded
            back to the canvas from the side bands. overflowX clip: the wide Objectives row can't
            widen the scroll area. */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: `150px ${band}px 300px`,
            gap: 40,
            overflowX: 'clip',
          }}
        >
          {/* Header at scale 0.7 (layout uses the scaled height). */}
          <Rect flow size={[1393.93 * 0.7, 206.03 * 0.7]}>
            <Rect size={[1393.93, 206.03]} scale={0.7}>
              {lang === 'is' ? (
                <Img a={STRETCH} pos={[4.48, 0]} size={[-107.61, 0]} sprite="Umræðu Tími" preserve />
              ) : (
                <Img sprite="Debate Time" preserve />
              )}
            </Rect>
          </Rect>

          {/* Active Topic */}
          <Rect ref={topicRef} flow size={[850, topicH]}>
            <Img sprite="Button Background Square" color="#FFFFFF32" sliced spritePpu={180} />
            {/* Measures the topic at full size to fit the box to it. */}
            <div
              ref={topicMeasureRef}
              aria-hidden
              style={{
                position: 'absolute',
                visibility: 'hidden',
                width: 850 - TOPIC_MARGIN_X,
                fontFamily: 'Iceland, sans-serif',
                fontSize: 75,
                lineHeight: 54.32 / 56,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'break-word',
              }}
            >
              {topicText}
            </div>
            <Rect a={[0, 1, 1, 1]} pos={[0, -62.75]} size={[0, 125.5]}>
              <Img sprite="Rectangle 117" color="#424242FF" sliced />
              <Img sprite="Rectangle 120" color="#282828FF" sliced />
              {topic && (
                <Text fontSize={110} color="#F5F5F5FF" align="Left" margin={[280.938, 0, 0, 0]}>
                  {isVersus ? t('Versus') : t('Scenario')}
                </Text>
              )}
              <Img pos={[-199, isVersus ? 0 : -6]} size={[80, 80]} sprite={isVersus ? 'swords_icon' : 'theater_icon'} color="#F5F5F5FF" />
            </Rect>
            <Rect a={STRETCH} pos={[0, -62.75]} size={[0, -125.51]}>
              <Text auto={[55, 75]} color="#414141FF" margin={[34.824, 0, 31.922, TOPIC_PAD_BOTTOM]}>
                {topicText}
              </Text>
            </Rect>
            <Img sprite="Button Border Pressed Square" color="#282828FF" sliced spritePpu={180} />
          </Rect>

          <CassetteDeck
            ref={deckRef}
            flow
            size={[DECK_W, DECK_H]}
            time={timerState === 'AllGroupsDone' && !swap ? '--:--' : time}
            seconds={remaining.current}
            state={timerState}
            onPlay={onPlay}
            onStop={onStop}
            onPause={onPause}
          >
            {current && (
              <TapeInWell
                key={current.id}
                group={current}
                players={playersOf(current.id)}
                spinning={timerState === 'Running'}
                x={-SWAP_DISTANCE * exit}
                lift={swap ? lift : 0}
                rot={-10 * exit}
                opacity={fades ? 1 - clamp01((exit - 0.5) / 0.5) : 1}
              />
            )}
            {incoming && (
              <TapeInWell
                key={incoming.id}
                group={incoming}
                players={playersOf(incoming.id)}
                spinning={false}
                x={SWAP_DISTANCE * (1 - enter)}
                lift={1 - drop}
                rot={8 * (1 - enter)}
                opacity={fades ? clamp01(enter / 0.5) : 1}
              />
            )}
            {timerState === 'AllGroupsDone' && (
              <Text
                a={STRETCH}
                fontSize={70}
                color="#9E9E9EFF"
                margin={[60, 0, 60, 0]}
                style={{ opacity: swap ? clamp01((u - 0.6) / 0.4) : 1 }}
              >
                {t('DM_all_groups_done')}
              </Text>
            )}
          </CassetteDeck>

          <TapeRack groups={groups} current={swap ? (swap.to ?? groups.length) : groupIndex} />

          {/* Objectives: wider than the viewport; the off-screen panels are clipped to the canvas
              (the Viewport mask), not shown in the side bands. Hidden entirely (with accusations)
              when Corruptions are off. */}
          {corruptionsOn && (
            <div style={{ width, flex: 'none', display: 'flex', justifyContent: 'center', overflowX: 'clip' }}>
            <Rect flow size={[1564, 1949.27]}>
              <ObjectiveTabs a={[0, 1, 0, 1]} pos={[782, -118.21]} size={[865.48, 216.42]} selected={tab} onTabChange={setTab} />
              <Rect a={[0, 1, 0, 1]} pos={[782, -1119]} size={[981, 1700]}>
                <Rect a={STRETCH} pos={[trackX, 0]}>
                  <AccusationPanel a={[0, 1, 0, 1]} pos={[-535, -686]} size={[800, 1400]} />
                  <ObjectiveColumn x={465} entries={active} showEmptyCard />
                  <ObjectiveColumn x={1465} entries={inactive} />
                </Rect>
              </Rect>
            </Rect>
            </div>
          )}
        </div>
      </div>

      {timerState === 'AllGroupsDone' && !swap && <Button3D pos={[0, -750]} size={[750, 200]} label={t('Next')} onClick={onNext} />}
      {checking && (
        <ConfirmDialog
          message={t('Corruptions_check')}
          cancelLabel={t('Not_yet')}
          confirmLabel={t('Yes')}
          onCancel={() => setChecking(false)}
          onConfirm={() => {
            setChecking(false)
            setFinishing(true)
          }}
        />
      )}
    </Screen>
  )
}

/** Active / Inactive Objectives container: VerticalLayoutGroup, spacing 50, upper centre. */
function ObjectiveColumn({ x, entries, showEmptyCard }: { x: number; entries: ObjectiveEntry[]; showEmptyCard?: boolean }) {
  return (
    <Rect a={[0, 1, 0, 1]} pos={[x, -361]} size={[800, 750]}>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 50 }}>
        {entries.map((e) => (
          <ObjectiveCard key={e.player.id} player={e.player} corruption={e.corruption} />
        ))}
        {showEmptyCard && entries.length === 0 && <NoCorruptionsCard />}
      </div>
    </Rect>
  )
}

/** A tape laid in the deck's well: x/rot move it, lift (0–1) holds it up off the well. */
function TapeInWell({ x, lift, rot, opacity, ...tape }: Omit<CassetteProps, 'pos' | 'size'> & { x: number; lift: number; rot: number; opacity: number }) {
  return (
    <Cassette
      {...tape}
      pos={[x, LIFT * lift]}
      size={[CASSETTE_W, CASSETTE_H]}
      rot={rot}
      scale={1 + 0.04 * lift}
      style={{ opacity, filter: lift > 0 ? `drop-shadow(0 ${8 + 30 * lift}px ${6 + 16 * lift}px rgba(0, 0, 0, ${0.25 + 0.15 * lift}))` : undefined }}
    />
  )
}
