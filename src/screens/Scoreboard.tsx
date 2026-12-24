// End-of-round score reveal (Unity ScoreboardController). One column per non-DM player (or per
// team, when Corruptions are off: see buildRows) with
// stacked bars bottom→top: old score (round 2+), group score, corruption + stolen. The phased
// animation lives in scoreboard/animation.ts; bars, marker lines and counters are written
// imperatively. Past 500 points the scale stretches (scaleFor), so the leader's bar stays at the
// top and the rest shrink with the marker lines.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createBus, sfx } from '../audio'
import * as M from '../game/model'
import { isOn, useGame } from '../game/store'
import { listNames, METRIC_NAMES, useLang, useLocalized, useT, type StringKey } from '../i18n'
import { MENU_TAB_REACH, menuTabBottom } from '../shell/Menu'
import { reducedMotion } from '../shell/motion'
import { Button3D } from '../ui/Button3D'
import { Img } from '../ui/Img'
import { Rect, STRETCH, type V2 } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { ScriptLabel } from '../ui/ScriptLabel'
import { PHONE_CANVAS, useStage } from '../ui/Stage'
import { Text } from '../ui/Text'
import {
  BAR_CONTAINER_HEIGHT,
  buildRows,
  leadingRows,
  markerSteps,
  peakScale,
  CALLOUT_HOLD,
  runScoreboardAnimation,
  scaleFor,
  type AnimValues,
  type Phase,
} from './scoreboard/animation'

/** Every marker line's value is a multiple of this; markerSteps picks which show. */
const MARKER_UNIT = 50
const MARKER_LINE_HEIGHT = 8
/** Marker lines and labels fade in and out as the scale passes a step. */
const MARKER_FADE = 'opacity 0.25s linear'

const COLUMN_X0 = 100
const COLUMN_PITCH = 115
/** Eight columns (DM Shuffle with eight players: the DM has one too) fit only a little closer. */
const COLUMN_PITCH_8 = 98
const BAR_WIDTH = 100
const SCORE_HEIGHT = 50
/** Room for a four-digit total over a column (columns are 115 apart). */
const SCORE_TEXT_WIDTH = 112
/** Sliced bar sprites have a 20-unit border on each end. */
const BAR_BORDER_SUM = 40
/** Old Score bar colours as authored per slot. */
const OLD_COLORS = ['#DF00F5FF', '#FF0000FF', '#FF0000FF', '#FF0000FF', '#FF0000FF', '#000000FF', '#000000FF', '#000000FF']
const CROWN_POS: V2[] = [[-10, 21.4], [-10, 21.4], [-10, 21.4], [-10, 21.4], [-10, 21.4], [-10, 21.4], [45, 101.2], [-10, 21.4]]
/** One leader wears gold; players tied for first each wear silver. */
const CROWN_GOLD = '#DBE90AFF'
const CROWN_SILVER = '#E8EDF2FF'
/**
 * The leaders' crowns bob 6 units up and down every 2.5 s (keyframes crown-bob in index.css), as a
 * CSS animation: a frame loop kept the main thread busy every frame the scores were on screen.
 * Each half swing eases like a sine, starting from the middle on the way up.
 */
const CROWN_BOB_HALF = Math.PI / 2.5
const CROWN_BOB = `crown-bob ${CROWN_BOB_HALF}s cubic-bezier(0.37, 0, 0.63, 1) ${-CROWN_BOB_HALF / 2}s infinite alternate`
const LOSER_DIM_ALPHA = 0.5
/** DM Shuffle: this round's DM's column and name (not in Unity, which had no DM column). */
const DM_ALPHA = 0.45
/**
 * The rotated names shrink until their longest word fits its 150-unit line (Unity: always 36, so a
 * long name broke mid-word over two or three lines and ran into its neighbours').
 */
const NAME_SIZE = [18, 36] as const

// Not in Unity: each phase is named in the middle of the screen, then lands with a shake.
/** The callout pops in past full size and settles. */
const CALLOUT_IN: Keyframe[] = [
  { opacity: 0, scale: '0.55', easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.2)' },
  { opacity: 1, scale: '1.08', offset: 0.65, easing: 'ease-in-out' },
  { opacity: 1, scale: '1' },
]
/** …and punches out towards the player as the points land. */
const CALLOUT_OUT: Keyframe[] = [
  { opacity: 1, scale: '1', easing: 'cubic-bezier(0.3, 0, 0.8, 0.6)' },
  { opacity: 0, scale: '1.35' },
]
/** The button rises into the hint's place once the scores are in (as popups do). */
const popIn = (el: HTMLElement | null) => {
  el?.animate(
    reducedMotion() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: 260, easing: 'cubic-bezier(0.34, 1.4, 0.64, 1)' },
  )
}
/** Screen shake: a damped wobble, at most 14 units (a few pixels on a phone) and 0.5°. */
const SHAKE: Keyframe[] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
  const d = Math.pow(0.62, k) * (k === 0 || k === 8 ? 0 : 1)
  const s = k % 2 ? 1 : -1
  return { transform: `translate(${s * 14 * d}px, ${-s * 7 * d}px) rotate(${s * 0.5 * d}deg)` }
})
const PHASE_LABELS: Record<Exclude<Phase, 'metric1' | 'metric2' | 'metric3'>, StringKey> = {
  votes: 'Score_group_votes',
  corruptions: 'Score_corruptions',
  stolen: 'StolenPoints',
  penalties: 'Score_penalties',
}

/**
 * Sets a sliced bar's height. Below the summed border height Unity shrinks the vertical
 * borders proportionally (CSS border-box can't), so the sprite is drawn at 40 units and
 * squashed with scaleY instead.
 */
function setBarHeight(el: HTMLElement | null, h: number) {
  if (!el) return
  el.style.height = `${h}px`
  // The Img child is bottom-anchored; only its height and squash change.
  const img = el.firstElementChild as HTMLElement
  const squash = h < BAR_BORDER_SUM
  img.style.top = 'auto'
  img.style.height = squash ? `${BAR_BORDER_SUM}px` : '100%'
  img.style.transformOrigin = 'bottom'
  img.style.transform = squash ? `scaleY(${h / BAR_BORDER_SUM})` : ''
}

/**
 * What the bar colours mean (not in Unity): green is points from votes (the groups' votes and the
 * DM's metric votes), red is points from corruptions (completed ones and points stolen by accusing).
 * The swatches are the bars' own sprites. With Corruptions off there are no red bars, and no key.
 */
function BarKey() {
  const t = useT()
  const key = (sprite: string, label: string) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
      <Rect flow size={[76, 52]}>
        <Img sprite={sprite} sliced />
      </Rect>
      <Text flow size={[0, 64]} nowrap fontSize={60} color="#2F2F2FFF" style={{ width: 'auto' }}>
        {label}
      </Text>
    </div>
  )
  return (
    <Rect a={[0, 0.5, 1, 0.5]} pos={[0, 648]} size={[0, 66]} style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 80 }}>
      {key('Group Score Bar', t('Score_key_votes'))}
      {key('Corruption Score Bar', t('Score_key_corruptions'))}
    </Rect>
  )
}

/** The header's centre (from the canvas centre) and scale; 35 above Unity's 750 to fit the key. */
const HEADER_Y = 785
const HEADER_SCALE = 0.8
/** Room kept between a shrunk header and the menu's tab. */
const TAB_GAP = 20
/** How much deeper under the tab the header may get before it has shrunk all the way. */
const SHRINK_RANGE = 40

/**
 * The header's scale. A phone's canvas can be shorter than the reference phone's (see Stage), which
 * raises the header, and on Android the menu's tab then covers its end (iOS raises the tab out of
 * its way, Android can't: its status bar icons are there). Once the header reaches deeper under the
 * tab than on the reference phone, where its lettering clears the tab's corner, it shrinks (over
 * `SHRINK_RANGE`) until it fits beside the tab.
 */
function useHeaderScale(width: number) {
  const { height, viewWidth, insets } = useStage()
  const deeper = (PHONE_CANVAS.height - height) / 2 - (menuTabBottom(0) - menuTabBottom(insets.top))
  if (deeper <= 0) return HEADER_SCALE
  const fit = Math.min(HEADER_SCALE, (viewWidth - 2 * (MENU_TAB_REACH + TAB_GAP)) / width)
  return HEADER_SCALE + (fit - HEADER_SCALE) * Math.min(1, deeper / SHRINK_RANGE)
}

const CALLOUT_SIZE = 125
const CALLOUT_WIDTH = 880

/**
 * The phase callout's lettering. A name too wide for one line at full size ("Mælikvarði:
 * Staðreyndir") breaks onto two (after a colon, else at the space nearest the middle) instead of
 * shrinking. The label measures itself before the first paint, so the one-line try never shows.
 */
function Callout({ text }: { text: string }) {
  const [lines, setLines] = useState<string[]>([text])
  const measure = (width: number) => {
    if (lines.length > 1 || width <= CALLOUT_WIDTH) return
    const colon = text.indexOf(': ')
    const spaces = [...text.matchAll(/ /g)].map((m) => m.index)
    if (!spaces.length) return
    const at = colon >= 0 ? colon + 1 : spaces.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a))
    setLines([text.slice(0, at).trim(), text.slice(at).trim()])
  }
  const pitch = CALLOUT_SIZE * 1.05
  return lines.map((line, i) => (
    <ScriptLabel
      key={i}
      text={line}
      pos={[0, ((lines.length - 1) / 2 - i) * pitch]}
      maxWidth={CALLOUT_WIDTH}
      fontSize={CALLOUT_SIZE}
      onMeasure={lines.length === 1 ? measure : undefined}
    />
  ))
}

function Bar({ barRef, sprite, color }: { barRef: (el: HTMLDivElement | null) => void; sprite: string; color: string }) {
  return (
    <div ref={barRef} style={{ position: 'absolute', left: -(BAR_WIDTH - 90) / 2, width: BAR_WIDTH, bottom: 0, height: 0 }}>
      <Img sprite={sprite} color={color} sliced />
    </div>
  )
}

/** One marker line (with its label) and what was last written to it. */
interface MarkerRefs {
  value: number
  line: HTMLDivElement | null
  label: HTMLDivElement | null
  y: number
  lineOn: boolean
  labelOn: boolean
}

/** Where a marker sits and whether its line and label show, on a given scale. */
function markerPose(value: number, scale: number) {
  const { line, label } = markerSteps(scale)
  const lineOn = value <= scale + 0.5 && value % line === 0
  return { y: (value * BAR_CONTAINER_HEIGHT) / scale, lineOn, labelOn: lineOn && value > 0 && value % label === 0 }
}

interface ColumnRefs {
  old: HTMLDivElement | null
  group: HTMLDivElement | null
  corr: HTMLDivElement | null
  score: HTMLDivElement | null
  total: HTMLSpanElement | null
  incrementer: HTMLDivElement | null
  lastTotal: number | null
}

export function Scoreboard() {
  const game = useGame((s) => s.game)
  const playTransition = useGame((s) => s.playTransition)
  const startNextRound = useGame((s) => s.startNextRound)
  const newGame = useGame((s) => s.newGame)
  const header = useLocalized({ sprite: 'Scoreboard', size: [1108, 215] as V2 }, { sprite: 'Stigatafla', size: [990, 270] as V2 })
  const headerScale = useHeaderScale(header.size[0])

  // OnEnable: rows, round and game-over are resolved once per visit.
  const [{ rows, round, gameOver, metrics, dmVoted, startScale, corruptions, dmRow }] = useState(() => {
    const s = useGame.getState()
    // Teams, not their members, when nothing tells the members apart: Corruptions off (and no DM
    // Shuffle, which moves players in and out of the DM's seat, where they score nothing).
    const corruptions = isOn(s.settings, 'corruptions')
    // With DM Shuffle the DM has a column too: they score in other rounds and may be winning.
    const dmShuffle = s.settings.dmShuffle
    const rows = buildRows(game, { byTeam: !corruptions && !dmShuffle, withDm: dmShuffle })
    return {
      rows,
      round: game.currentRound,
      gameOver: M.isGameOver(game, s.settings.rounds),
      metrics: game.selectedMetrics,
      // The DM ranked the teams instead of the teams voting (Team Voting off, or two teams, with Metrics off).
      dmVoted: s.isDMRankVoting,
      startScale: scaleFor({ old: rows.map((r) => r.oldScore), group: rows.map(() => 0), corr: rows.map(() => 0) }),
      corruptions,
      // This round's DM, whose column (DM Shuffle only) is faded: they sat the round out.
      dmRow: dmShuffle ? rows.findIndex((r) => r.player.id === M.dmId(game)) : -1,
    }
  })
  const showOld = round > 1
  // Once the game is over the winners stand out and the rest dim (Unity); until then only this
  // round's DM is faded.
  const columnAlpha = (i: number) => (winners.length ? (winners.includes(i) ? 1 : LOSER_DIM_ALPHA) : i === dmRow ? DM_ALPHA : 1)
  const pitch = rows.length > 7 ? COLUMN_PITCH_8 : COLUMN_PITCH
  const [incrementers, setIncrementers] = useState<(string | null)[]>(() => rows.map(() => null))
  // Everyone tied for first: the crowned leaders, and the winners once the game is over.
  const [leaders, setLeaders] = useState<number[]>([])
  const [winners, setWinners] = useState<number[]>([])
  // The scores are all in. Until then a hint stands where the button will be, so a tap meant to
  // skip can't also start the next round (or a new game, before the winner was shown).
  const [revealed, setRevealed] = useState(false)
  const t = useT()
  const lang = useLang()
  // The animation reads the current language as each phase starts.
  const tRef = useRef(t)
  tRef.current = t
  const cols = useRef<ColumnRefs[]>(
    rows.map(() => ({ old: null, group: null, corr: null, score: null, total: null, incrementer: null, lastTotal: null })),
  )
  // Marker lines every 50 points up to the highest the scale will reach; the scale picks which show.
  const markers = useRef<MarkerRefs[]>(
    Array.from({ length: Math.floor(peakScale(rows) / MARKER_UNIT) + 1 }, (_, k) => {
      const value = k * MARKER_UNIT
      return { value, line: null, label: null, ...markerPose(value, startScale) }
    }),
  )

  // ApplyAllBarsAndCounters: the stacked bars share the column's height at the current scale,
  // which stretches past 500 to the tallest bar (scaleFor), so the leader stays at the top.
  const apply = (v: AnimValues) => {
    const scale = scaleFor(v)
    const pixelsPerPoint = BAR_CONTAINER_HEIGHT / scale
    for (const m of markers.current) {
      const pose = markerPose(m.value, scale)
      if (m.line && pose.y !== m.y) m.line.style.bottom = `${pose.y}px`
      if (m.line && pose.lineOn !== m.lineOn) m.line.style.opacity = pose.lineOn ? '1' : '0'
      if (m.label && pose.labelOn !== m.labelOn) m.label.style.opacity = pose.labelOn ? '1' : '0'
      Object.assign(m, pose)
    }
    cols.current.forEach((c, i) => {
      let budget = BAR_CONTAINER_HEIGHT
      const take = (points: number) => {
        const h = Math.min(Math.max(points * pixelsPerPoint, 0), Math.max(0, budget))
        budget -= h
        return h
      }
      const oldH = take(v.old[i])
      const groupH = take(v.group[i])
      const corrH = take(v.corr[i])
      // The column is a reversed VerticalLayoutGroup: each child sits on top of the previous.
      const base = showOld ? oldH : 0
      setBarHeight(c.old, oldH)
      setBarHeight(c.group, groupH)
      setBarHeight(c.corr, corrH)
      if (c.group) c.group.style.bottom = `${base}px`
      if (c.corr) c.corr.style.bottom = `${base + groupH}px`
      const top = base + groupH + corrH
      if (c.score) c.score.style.bottom = `${top}px`
      if (c.incrementer) c.incrementer.style.bottom = `${top + SCORE_HEIGHT}px`
      if (c.total && c.lastTotal !== v.totals[i]) {
        c.total.textContent = String(v.totals[i])
        c.lastTotal = v.totals[i]
      }
    })
  }
  const applyRef = useRef(apply)
  applyRef.current = apply

  useLayoutEffect(() => {
    applyRef.current({
      old: rows.map((r) => r.oldScore),
      group: rows.map(() => 0),
      corr: rows.map(() => 0),
      overflow: rows.map(() => 0),
      totals: rows.map((r) => r.oldScore),
    })
  }, [rows])

  // The phase callout (middle of the screen) and the shaking layer.
  const shakeEl = useRef<HTMLDivElement>(null)
  const calloutEl = useRef<HTMLDivElement>(null)
  const calloutAnim = useRef<Animation | null>(null)
  const [calloutText, setCalloutText] = useState('')
  const callout = (text: string | null) => {
    const el = calloutEl.current
    if (!el) return
    calloutAnim.current?.cancel()
    if (text) setCalloutText(text)
    const reduced = reducedMotion()
    calloutAnim.current = el.animate(
      reduced ? [{ opacity: text ? 0 : 1 }, { opacity: text ? 1 : 0 }] : text ? CALLOUT_IN : CALLOUT_OUT,
      { duration: text ? 300 : 200, fill: 'forwards' },
    )
  }
  const impact = () => {
    if (!reducedMotion()) shakeEl.current?.animate(SHAKE, { duration: 340 })
  }
  const calloutRef = useRef(callout)
  calloutRef.current = callout
  const impactRef = useRef(impact)
  impactRef.current = impact

  useEffect(() => {
    // The reveal's sounds play on a bus of their own: skipping cuts what is still scheduled.
    const bus = createBus()
    let phase = 0
    let running = true
    // A tap anywhere skips to the end (Unity: holding sped it up). Taps on the button still work.
    let skipped = false
    const skip = () => {
      if (skipped) return
      skipped = true
      calloutAnim.current?.cancel()
      calloutAnim.current = null
      for (const a of shakeEl.current?.getAnimations() ?? []) a.cancel()
      if (!running) return
      bus.cut()
      sfx.score.skip()
    }
    window.addEventListener('pointerdown', skip, true)

    const ctrl = new AbortController()
    runScoreboardAnimation(
      rows,
      {
        apply: (v) => applyRef.current(v),
        setIncrementers,
        phaseLabel: (phase) => {
          const t = tRef.current
          if (phase === 'votes' && dmVoted) return t('Score_dm_votes')
          if (phase === 'metric3') return t('Score_best_overall')
          if (phase !== 'metric1' && phase !== 'metric2') return t(PHASE_LABELS[phase])
          const metric = metrics[phase === 'metric1' ? 0 : 1]
          return metric ? t('Score_metric', t(METRIC_NAMES[metric])) : ''
        },
        callout: (text) => {
          if (text) sfx.score.callout(CALLOUT_HOLD, bus)
          calloutRef.current(text)
        },
        impact: () => {
          sfx.score.impact(phase++, bus)
          impactRef.current()
        },
        grow: (seconds, amounts, down) => sfx.score.grow(seconds, Math.max(0, ...amounts.map(Math.abs)), down, bus),
        climb: () => sfx.score.climb(bus),
      },
      () => skipped,
      ctrl.signal,
    ).then(() => {
      if (ctrl.signal.aborted) return
      running = false
      setRevealed(true)
      // The leaders are crowned every round; the victory treatment only once the game is over.
      const leads = leadingRows(rows)
      setLeaders(leads)
      if (gameOver) setWinners(leads)
      if (leads.length) sfx.score.winners(gameOver)
    })
    return () => {
      ctrl.abort()
      bus.cut()
      window.removeEventListener('pointerdown', skip, true)
    }
  }, [rows, metrics, gameOver, dmVoted])

  // Once the game is over the caption names the winners (in the current language). While the
  // scores come in it stays empty: each phase is named by the callout in the middle instead.
  const caption = winners.length
    ? t(winners.length > 1 ? 'Score_tie_wins' : 'Score_wins', listNames(lang, winners.map((i) => rows[i].name)))
    : ''

  const onRoundButton = () => {
    if (!gameOver) playTransition(t('Transition_round', round + 1), 'nextRound', startNextRound)
    else playTransition(t('Transition_new_game'), 'newGame', newGame)
  }

  return (
    <Screen>
      {/* Everything shakes together when a phase's points land. */}
      <div ref={shakeEl} style={{ position: 'absolute', inset: 0 }}>
        {/* Header, key and caption are spread a little from Unity's (header 750, caption 602) to fit the key.
            The caption only names the winners (Unity also named each phase there). */}
        <Rect pos={[0, HEADER_Y]} size={[1108, 215]} scale={headerScale}>
          <Img size={header.size} sprite={header.sprite} preserve />
        </Rect>
        {corruptions && <BarKey />}
        {/* Shrinks to fit when a tie names several winners. */}
        <Text a={[0, 0.5, 1, 0.5]} pos={[0, 572]} size={[0, 119.73]} auto={[40, 75]} color="#282828FF">
          {caption}
        </Text>

        {/* Marker lines (CanvasGroup alpha 0.5): at 500 points, every 50 labelled every 100, as in
            Unity; sparser as the scale stretches. apply() moves them and fades them in and out. */}
        <Rect a={[0, 0.5, 1, 0.5]} pos={[0, 78.68]} size={[0, 1100]} style={{ opacity: 0.5 }}>
          {markers.current.map((m) => (
            <div
              key={m.value}
              ref={(el) => void (m.line = el)}
              style={{ position: 'absolute', left: 0, right: 0, bottom: m.y, height: MARKER_LINE_HEIGHT, opacity: m.lineOn ? 1 : 0, transition: MARKER_FADE }}
            >
              <Rect a={[0.5, 0, 0.5, 0]} pivot={[0.5, 0]} size={[800, MARKER_LINE_HEIGHT]}>
                <Img sprite="Line 20_0" />
                <div ref={(el) => void (m.label = el)} style={{ position: 'absolute', inset: 0, opacity: m.labelOn ? 1 : 0, transition: MARKER_FADE }}>
                  <Text a={[1, 0.5, 1, 0.5]} pos={[-52.97, -20]} size={[105.93, 50]} fontSize={50} color="#414141FF" align="TopRight">
                    {m.value}
                  </Text>
                </div>
              </Rect>
            </div>
          ))}
        </Rect>

        {/* Player columns (HorizontalLayoutGroup: left pad 100, spacing 25, bottom pad 4). */}
        <Rect a={[0, 0.5, 1, 0.5]} pos={[0, 78.68]} size={[0, 1100]}>
          {rows.map((row, i) => (
            <Rect
              key={row.key}
              a={[0, 0, 0, 0]}
              pivot={[0, 0]}
              pos={[COLUMN_X0 + i * pitch, 4]}
              size={[90, 1100]}
              style={{ opacity: columnAlpha(i) }}
            >
              {showOld && <Bar barRef={(el) => void (cols.current[i].old = el)} sprite="Group Score Bar" color={OLD_COLORS[i]} />}
              <Bar barRef={(el) => void (cols.current[i].group = el)} sprite="Group Score Bar" color="#FFFFFFFF" />
              <Bar barRef={(el) => void (cols.current[i].corr = el)} sprite="Corruption Score Bar" color="#FFFFFFFF" />
              <div ref={(el) => void (cols.current[i].score = el)} style={{ position: 'absolute', left: 0, width: 90, height: SCORE_HEIGHT, bottom: 0 }}>
                {/* Wider than the column and on one line: past 500 a total can run to four digits. */}
                <Text a={[0.5, 0, 0.5, 1]} size={[SCORE_TEXT_WIDTH, 0]} nowrap fontSize={50} color="#2F2F2FFF" align="Top">
                  <span ref={(el) => void (cols.current[i].total = el)} />
                </Text>
                {leaders.includes(i) && (
                  <div style={{ position: 'absolute', inset: 0, animation: CROWN_BOB }}>
                    <Rect a={[0, 1, 0, 1]} pos={CROWN_POS[i]} size={[512, 512]} scale={0.2} rot={15.336}>
                      <Img sprite="crown" color={leaders.length > 1 ? CROWN_SILVER : CROWN_GOLD} />
                    </Rect>
                  </div>
                )}
              </div>
              {/* Score Incrementer: "+N" / "-N", visible only while this row animates. */}
              <div
                ref={(el) => void (cols.current[i].incrementer = el)}
                style={{ position: 'absolute', left: (90 - 167.01) / 2, width: 167.01, height: SCORE_HEIGHT, bottom: 0, visibility: incrementers[i] ? 'visible' : 'hidden' }}
              >
                <Text a={STRETCH} rot={349.163} fontSize={50} color="#2F2F2FFF" align="TopRight">
                  {incrementers[i] ?? ''}
                </Text>
              </div>
            </Rect>
          ))}
        </Rect>

        {/* Rotated player (or team) names (not dimmed: they live outside the column CanvasGroups). */}
        <Rect a={[0, 0.5, 1, 0.5]} pos={[0, -560.66]} size={[0, 178.68]}>
          {rows.map((row, i) => (
            <Text
              key={row.key}
              a={[0, 1, 0, 1]}
              pos={[145 + i * pitch, -90]}
              size={[150, 100]}
              rot={70}
              font="Liberation"
              bold
              auto={NAME_SIZE}
              color="#282728FF"
              align="Right"
              style={!winners.length && i === dmRow ? { opacity: DM_ALPHA } : undefined}
            >
              {row.name}
            </Text>
          ))}
        </Rect>

        {revealed ? (
          <div ref={popIn} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            <Button3D
              pos={[0, -750]}
              size={[750, 200]}
              label={t(gameOver ? 'New_game' : 'Next_round')}
              text={{ margin: [50.093, 0, 46.515, 0] }}
              onClick={onRoundButton}
              style={{ pointerEvents: 'auto' }}
            />
          </div>
        ) : (
          <Text pos={[0, -750]} size={[750, 100]} fontSize={64} color="#282828FF">
            {t('Score_skip')}
          </Text>
        )}

        {/* The phase being added, big in the middle of the screen (hidden between phases). */}
        <Rect ref={calloutEl} pos={[0, 120]} size={[979, 320]} style={{ opacity: 0, pointerEvents: 'none' }}>
          <Callout key={calloutText} text={calloutText} />
        </Rect>
      </div>
    </Screen>
  )
}
