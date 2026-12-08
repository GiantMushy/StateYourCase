// "Debate Time" — the DM's screen while groups present (Unity DMDisplayController). One
// vertical ScrollRect holds the topic, a cassette deck (the timer, with the presenting group as
// the loaded tape), the turn-order tape rack and a three-panel objective area
// (Accusation | Active | Inactive) switched by icon tabs.
// Ending a turn (Stop, or the timer reaching 0) ejects the tape and drops in the next group's;
// after the last group the deck is left empty and locked, and Next leads on to the objections
// (Accusations), once the DM confirms every completed corruption is marked, then voting.
import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as M from '../game/model'
import { isOn, useGame } from '../game/store'
import type { Corruption, CorruptionType, Player } from '../game/types'
import { sfx } from '../audio'
import { buzz } from '../haptics'
import { useLang, useT } from '../i18n'
import { reducedMotion, setOff } from '../shell/motion'
import { clamp01, easeInCubic, easeInOutCubic, easeOutCubic, lerp } from '../ui/anim'
import { Button3D } from '../ui/Button3D'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Img } from '../ui/Img'
import { Rect, STRETCH, type RectProps } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { ScriptLabel } from '../ui/ScriptLabel'
import { useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import { AccusationPanel } from './dm/AccusationPanel'
import { Cassette, CASSETTE_H, CASSETTE_W, type CassetteProps } from './dm/Cassette'
import { CassetteDeck, DECK_H, DECK_W } from './dm/CassetteDeck'
import { NoCorruptionsCard, ObjectiveCard } from './dm/ObjectiveCard'
import { ObjectiveTabs, type ObjectiveTab } from './dm/ObjectiveTabs'
import { createClock, type TimerState } from './dm/timer'
import { TapeRack } from './dm/TapeRack'
import { useSettle } from './dm/useSettle'

/** Tape swap (eject → pull out → slide in → drop), and the counter rewind over it. */
const SWAP_DURATION = 0.9
/** How far a tape travels sideways to leave/enter the screen. */
const SWAP_DISTANCE = 1150
/** How high a tape is held above the well while it's out. */
const LIFT = 44
const easeOutBack = (u: number) => 1 + 2.4 * Math.pow(u - 1, 3) + 1.4 * Math.pow(u - 1, 2)
/** The swap's moves at u (0–1 through SWAP_DURATION). */
const swapAt = (u: number) => ({
  // Outgoing tape: pops up out of the well, then is pulled off to the left.
  lift: easeOutBack(clamp01(u / 0.28)),
  exit: easeInCubic(clamp01((u - 0.22) / 0.4)),
  // Incoming tape: slides in from the right held above the well, then drops into it.
  enter: easeOutCubic(clamp01((u - 0.4) / 0.38)),
  drop: easeInCubic(clamp01((u - 0.8) / 0.2)),
})
/** Time's up: the deck jolts sideways (a transform, so it doesn't fight the landing dip's translate). */
const DECK_SHAKE: Keyframe[] = [0, -14, 11, -7, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }))
/** "Time's up!" over the tape, in the word art's lettering. */
const TIME_UP = { fontSize: 150, maxWidth: 700 }
/** The last seconds of a turn that tick (sfx.deck.countdown). */
const COUNTDOWN_TICKS = 5
/** After the last group, the counter shows --:-- once the tape is this far along its way out. */
const BLANK_AT_EXIT = 0.15
/** The swap's animations are these curves sampled every 20 ms. */
const SWAP_STEPS = 45
const sampled = (frame: (u: number) => Keyframe): Keyframe[] =>
  Array.from({ length: SWAP_STEPS + 1 }, (_, i) => ({ ...frame(i / SWAP_STEPS), offset: i / SWAP_STEPS }))
/** A tape at x, turned by rot (Unity degrees) and held lift (0–1) up off the well. */
const tapePose = (x: number, lift: number, rot: number, opacity: number): Keyframe => ({
  transform: `translate(${x}px, ${-LIFT * lift}px) rotate(${-rot}deg) scale(${1 + 0.04 * lift})`,
  opacity,
})
/** Its shadow, which grows (and drops further below it) the higher it is held. */
const shadowPose = (lift: number): Keyframe => ({ opacity: clamp01(lift), transform: `translateY(${30 * (clamp01(lift) - 1)}px)` })
/** Topic box: Unity's fixed size is the maximum; header height, text margins and padding. */
const TOPIC_MAX_H = 541.18
const TOPIC_HEADER_H = 125.5
const TOPIC_MARGIN_X = 34.824 + 31.922
const TOPIC_PAD_BOTTOM = 10.157
const TOPIC_PAD_Y = 50

/** Objectives box: Unity's size, and its panels' top below the box's top (the track at -1119,
 *  1700 tall; the panels at -361 / -686, 750 / 1400 tall: both 14 above the track's top). */
const OBJECTIVES_W = 1564
const OBJECTIVES_H = 1949.27
const PANEL_TOP = 1119 - 1700 / 2 + (361 - 750 / 2)
/** Room left under a panel's content, inside the box's clip (a card's pop when it's marked done). */
const PANEL_SLACK = 50
/** The Next button (after the last group), which the end of the list has to clear. */
const NEXT_Y = -750
const NEXT_H = 200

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
  const corruptionsOn = useGame((s) => isOn(s.settings, 'corruptions'))
  // Each team's turn on the timer (a menu setting, locked while the game runs).
  const [turnSeconds] = useState(() => useGame.getState().settings.timerMinutes * 60)

  // OnEnable snapshot: group turn order by id. Back from the objections, every group has spoken.
  const [groups] = useState(() => M.groupList(useGame.getState().game))
  const [debateDone] = useState(() => useGame.getState().debateDone)
  const [groupIndex, setGroupIndex] = useState(() => (debateDone ? groups.length : 0))
  const [tab, setTab] = useState<ObjectiveTab>('Active')
  const trackX = useSettle(TRACK_OFFSET[tab], TRACK_SPEED)

  // ---------------------------------------------------------------- timer + group turns

  const [timerState, setTimerState] = useState<TimerState>(debateDone ? 'AllGroupsDone' : 'Stopped')
  const [clock] = useState(() => createClock(debateDone ? null : turnSeconds))

  /**
   * Non-null while tapes are swapped (Unity isTransitioning): the loaded tape ejects and leaves,
   * the next group's tape (if any) drops in, and the counter rewinds to full meanwhile. React only
   * renders its start and end; the tapes move on the compositor (the layout effect below).
   */
  const [swap, setSwap] = useState<{ to: number | null } | null>(null)
  const currentRef = useRef<HTMLDivElement>(null)
  const incomingRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)
  // The deck dips as a tape lands in it.
  const deckRef = useRef<HTMLDivElement>(null)
  // On a window wider than the canvas (pillarboxed: the iOS app, iPad) the screen reaches into the
  // side bands (App: bleedX), so a swapped tape leaves at the window's edge, not the canvas's.
  const { width, height, viewWidth } = useStage()
  const band = Math.max(0, (viewWidth - width) / 2)
  // Where the window is too wide for a tape to get out of sight (iPad), it fades as it goes.
  const fades = SWAP_DISTANCE < width / 2 + band + CASSETTE_W / 2

  const swapTo = (to: number | null) => {
    setTimerState(to === null ? 'AllGroupsDone' : 'Stopped')
    setSwap({ to })
  }

  // The swap's animations, built once the incoming tape (or the empty deck's message) is in the
  // DOM. They wait in their first pose until the frame that first draws them is done (setOff): on
  // an iPad that frame took a third of a second, which ate the start of the swap.
  useLayoutEffect(() => {
    if (!swap) return
    const { to } = swap
    const moves: Animation[] = []
    const add = (el: Element | null | undefined, frame: (u: number) => Keyframe, fill: FillMode) => {
      if (el) moves.push(el.animate(sampled(frame), { duration: SWAP_DURATION * 1000, fill }))
    }
    const shadowOf = (tape: HTMLElement | null) => tape?.querySelector('[data-shadow]')
    // The outgoing tape stays where it went until React drops it; the others end at rest.
    const out = currentRef.current
    add(
      out,
      (u) => {
        const { lift, exit } = swapAt(u)
        return tapePose(-SWAP_DISTANCE * exit, lift, -10 * exit, fades ? 1 - clamp01((exit - 0.5) / 0.5) : 1)
      },
      'forwards',
    )
    add(shadowOf(out), (u) => shadowPose(swapAt(u).lift), 'forwards')
    const inc = incomingRef.current
    add(
      inc,
      (u) => {
        const { enter, drop } = swapAt(u)
        return tapePose(SWAP_DISTANCE * (1 - enter), 1 - drop, 8 * (1 - enter), fades ? clamp01(enter / 0.5) : 1)
      },
      'backwards',
    )
    add(shadowOf(inc), (u) => shadowPose(1 - swapAt(u).drop), 'backwards')
    add(doneRef.current, (u) => ({ opacity: clamp01((u - 0.6) / 0.4) }), 'backwards')
    const dip =
      to !== null && deckRef.current
        ? deckRef.current.animate([{ translate: '0 0' }, { translate: '0 10px' }, { translate: '0 0' }], { duration: 180, delay: SWAP_DURATION * 1000, easing: 'ease-out' })
        : null

    // The counter rewinds to full in step with the tapes; after the last group it goes blank as
    // the tape slides out.
    const from = clock.get() ?? turnSeconds
    const pace = moves[0]
    let raf = 0
    const count = () => {
      const u = clamp01(Number(pace?.effect?.getComputedTiming().progress ?? 0))
      if (to !== null) clock.set(lerp(from, turnSeconds, easeInOutCubic(u)))
      else if (swapAt(u).exit >= BLANK_AT_EXIT) return clock.set(null)
      raf = requestAnimationFrame(count)
    }

    let done = false
    void Promise.all(moves.map((a) => a.finished)).then(
      () => {
        done = true
        cancelAnimationFrame(raf)
        clock.set(to === null ? null : turnSeconds)
        setGroupIndex(to ?? groups.length)
        setSwap(null)
      },
      () => {},
    )
    setOff(dip ? [...moves, dip] : moves, 2, () => {
      sfx.deck.swap(to !== null, SWAP_DURATION)
      raf = requestAnimationFrame(count)
    })
    return () => {
      cancelAnimationFrame(raf)
      // Left mid-swap. (At its end the landed tape's dip plays on.)
      if (!done) for (const a of [...moves, dip]) a?.cancel()
    }
    // Built once per swap, with the window's width at its start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swap])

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
    let shown = Math.floor(clock.get() ?? 0)
    const tick = (now: number) => {
      const dt = Math.max(0, now - last) / 1000
      last = now
      const left = Math.max(0, (clock.get() ?? 0) - dt)
      clock.set(left)
      // The last five seconds tick softly as the counter shows each one.
      const whole = Math.floor(left)
      if (whole !== shown) {
        shown = whole
        if (whole >= 1 && whole <= COUNTDOWN_TICKS) sfx.deck.countdown(whole)
      }
      // Out of time: the deck stops with the tape still in (Unity loaded the next one at once),
      // shows it and buzzes; Stop moves on.
      if (left <= 0) {
        setTimerState('TimeUp')
        sfx.deck.timeUp()
        buzz()
        if (!reducedMotion()) deckRef.current?.animate(DECK_SHAKE, { duration: 380 })
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [timerState, clock])

  // The keys clack on their own (CassettButton); a key that stays down catches in its latch, and
  // the tape's motor runs up or winds down.
  const onPlay = () => {
    if (swap) return
    if (timerState === 'Stopped' || timerState === 'Paused') {
      setTimerState('Running')
      sfx.deck.latch()
      sfx.deck.motor(true, 0.04)
    }
  }
  const onPause = () => {
    if (swap || timerState !== 'Running') return
    setTimerState('Paused')
    sfx.deck.latch()
    sfx.deck.motor(false)
  }
  const onStop = () => {
    if (swap) return
    if (timerState === 'Running' || timerState === 'Paused' || timerState === 'TimeUp') {
      if (timerState === 'Running') sfx.deck.motor(false)
      sfx.deck.latch()
      advanceToNextGroup()
    }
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
  // during the other groups' turns. Once every group has spoken they are all active again, so the
  // DM sees every corruption when asked whether they're all marked (they were in Inactive).
  const debateOver = groupIndex >= groups.length
  const isActive = ({ player, corruption }: ObjectiveEntry) =>
    debateOver || (corruption.type === 'Interruption' ? player.groupId !== currentGroupId : player.groupId === currentGroupId)
  const active = entries.filter(isActive)
  const inactive = entries.filter((e) => !isActive(e))

  // The Objectives box ends under the shown panel's content (Unity: a fixed 1949, a screen's
  // height of empty scroll under a short list), and the scroll there clears the Next button. It
  // clips what hangs below it (the other panels, the fixed-size frames). While panels slide it
  // fits the tallest; switched to a shorter one while scrolled down, it keeps what's in view and
  // only gives up the part below the view.
  const bottomPad = Math.max(300, height / 2 + NEXT_Y + NEXT_H / 2 + 40)
  const sliding = trackX !== TRACK_OFFSET[tab]
  const scrollRef = useRef<HTMLDivElement>(null)
  const objectivesRef = useRef<HTMLDivElement>(null)
  const [objectivesH, setObjectivesH] = useState(OBJECTIVES_H)
  useLayoutEffect(() => {
    const box = objectivesRef.current
    const scroller = scrollRef.current
    if (!box || !scroller) return
    const shown = [...box.querySelectorAll<HTMLElement>(sliding ? '[data-panel-content]' : `[data-panel="${tab}"] [data-panel-content]`)]
    const fit = () => {
      if (!box.offsetWidth || !shown.length) return
      // Canvas units per measured px, whatever the zoom.
      const unit = OBJECTIVES_W / box.offsetWidth
      const wanted = PANEL_TOP + Math.max(...shown.map((c) => c.offsetHeight)) * unit + PANEL_SLACK
      const inView = (scroller.scrollTop + scroller.clientHeight - box.offsetTop) * unit - bottomPad
      setObjectivesH(Math.max(wanted, inView))
    }
    fit()
    const observer = new ResizeObserver(fit)
    for (const c of shown) observer.observe(c)
    return () => observer.disconnect()
  }, [tab, sliding, corruptionsOn, bottomPad])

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

  return (
    <Screen>
      <div ref={scrollRef} className="scroll-y" style={{ position: 'absolute', top: 0, bottom: 0, left: -band, right: -band }}>
        {/* Content: VerticalLayoutGroup padding top 150 / bottom 300 (more where the Next button
            needs it), spacing 40, upper centre; padded back to the canvas from the side bands.
            overflowX clip: the wide Objectives row can't widen the scroll area. */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: `150px ${band}px ${bottomPad}px`,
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
            clock={clock}
            state={timerState}
            onPlay={onPlay}
            onStop={onStop}
            onPause={onPause}
          >
            {current && (
              <TapeInWell key={current.id} ref={currentRef} group={current} players={playersOf(current.id)} spinning={timerState === 'Running'} />
            )}
            {incoming && <TapeInWell key={incoming.id} ref={incomingRef} group={incoming} players={playersOf(incoming.id)} spinning={false} />}
            {timerState === 'TimeUp' && <TimeUp text={t('DM_time_up')} />}
            {timerState === 'AllGroupsDone' && (
              <div ref={doneRef} style={{ position: 'absolute', inset: 0 }}>
                <Text a={STRETCH} fontSize={70} color="#9E9E9EFF" margin={[60, 0, 60, 0]}>
                  {t('DM_all_groups_done')}
                </Text>
              </div>
            )}
          </CassetteDeck>

          <TapeRack groups={groups} current={swap ? (swap.to ?? groups.length) : groupIndex} />

          {/* Objectives: wider than the viewport; the off-screen panels are clipped to the canvas
              (the Viewport mask), not shown in the side bands. Hidden entirely (with accusations)
              when Corruptions are off. */}
          {corruptionsOn && (
            <div style={{ width, flex: 'none', display: 'flex', justifyContent: 'center', overflowX: 'clip' }}>
            <Rect ref={objectivesRef} flow size={[OBJECTIVES_W, objectivesH]} style={{ overflow: 'clip' }}>
              <ObjectiveTabs a={[0, 1, 0, 1]} pos={[782, -118.21]} size={[865.48, 216.42]} selected={tab} onTabChange={setTab} />
              <Rect a={[0, 1, 0, 1]} pos={[782, -1119]} size={[981, 1700]}>
                <Rect a={STRETCH} pos={[trackX, 0]}>
                  <AccusationPanel a={[0, 1, 0, 1]} pos={[-535, -686]} size={[800, 1400]} data-panel="Accusation" />
                  <ObjectiveColumn x={465} entries={active} showEmptyCard data-panel="Active" />
                  <ObjectiveColumn x={1465} entries={inactive} data-panel="Inactive" />
                </Rect>
              </Rect>
            </Rect>
            </div>
          )}
        </div>
      </div>

      {timerState === 'AllGroupsDone' && !swap && <Button3D pos={[0, NEXT_Y]} size={[750, NEXT_H]} label={t('Next')} onClick={onNext} />}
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
function ObjectiveColumn({ x, entries, showEmptyCard, 'data-panel': panel }: {
  x: number
  entries: ObjectiveEntry[]
  showEmptyCard?: boolean
  'data-panel': ObjectiveTab
}) {
  return (
    <Rect a={[0, 1, 0, 1]} pos={[x, -361]} size={[800, 750]} data-panel={panel}>
      {/* As tall as its cards (the Objectives box is measured to it). */}
      <div data-panel-content style={{ position: 'absolute', top: 0, left: 0, right: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 50 }}>
        {entries.map((e) => (
          <ObjectiveCard key={e.player.id} player={e.player} corruption={e.corruption} />
        ))}
        {showEmptyCard && entries.length === 0 && <NoCorruptionsCard />}
      </div>
    </Rect>
  )
}

/**
 * Over the tape once its time has run out (not in Unity): the tape darkens and "Time's up!" lands
 * on it. It stays until the DM presses Stop.
 */
function TimeUp({ text }: { text: string }) {
  return (
    <>
      <Rect size={[CASSETTE_W, CASSETTE_H]} className="timeup-fade" style={{ pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: 56, background: 'rgba(30, 30, 30, 0.5)' }} />
      </Rect>
      <div className="timeup-pop" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <ScriptLabel text={text} pos={[0, 0]} maxWidth={TIME_UP.maxWidth} fontSize={TIME_UP.fontSize} />
      </div>
    </>
  )
}

/**
 * A tape laid in the deck's well, over the shadow it casts when lifted out (hidden at rest). The
 * swap moves it and fades the shadow in; the shadow is drawn once, so only opacity and transforms
 * change while it moves (an animated drop-shadow filter redrew the whole tape every frame).
 */
const TapeInWell = forwardRef<HTMLDivElement, Omit<CassetteProps, keyof RectProps>>(function TapeInWell(tape, ref) {
  return (
    <Rect ref={ref} size={[CASSETTE_W, CASSETTE_H]}>
      <div data-shadow style={{ position: 'absolute', inset: 0, borderRadius: 56, boxShadow: '0 38px 22px rgba(0, 0, 0, 0.4)', opacity: 0 }} />
      <Cassette {...tape} a={STRETCH} />
    </Rect>
  )
})
