// End-of-round score reveal (Unity ScoreboardController). One column per non-DM player with
// stacked bars bottom→top: old score (round 2+), group score, corruption + stolen. The phased
// animation lives in scoreboard/animation.ts; bars and counters are written imperatively.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as M from '../game/model'
import { useGame } from '../game/store'
import { listNames, METRIC_NAMES, useLang, useLocalized, useT, type StringKey } from '../i18n'
import { reducedMotion } from '../shell/motion'
import { useFrame } from '../ui/anim'
import { Button3D } from '../ui/Button3D'
import { Img } from '../ui/Img'
import { Rect, STRETCH, type V2 } from '../ui/Rect'
import { Screen } from '../ui/Screen'
import { ScriptLabel } from '../ui/ScriptLabel'
import { Text } from '../ui/Text'
import {
  BAR_CONTAINER_HEIGHT,
  PIXELS_PER_POINT,
  buildRows,
  leadingRows,
  runScoreboardAnimation,
  type AnimValues,
  type Phase,
} from './scoreboard/animation'

const MARKER_STEP = 50
const MARKER_LINE_HEIGHT = 8
/** VerticalLayoutGroup spacing is set so marker k sits at k × 50 points (99 units apart). */
const MARKER_PITCH = MARKER_STEP * PIXELS_PER_POINT
const LABELLED_MARKERS = [100, 200, 300, 400, 500]

const COLUMN_X0 = 100
const COLUMN_PITCH = 115
const BAR_WIDTH = 100
const SCORE_HEIGHT = 50
/** Sliced bar sprites have a 20-unit border on each end. */
const BAR_BORDER_SUM = 40
/** Old Score bar colours as authored per slot. */
const OLD_COLORS = ['#DF00F5FF', '#FF0000FF', '#FF0000FF', '#FF0000FF', '#FF0000FF', '#000000FF', '#000000FF']
const CROWN_POS: V2[] = [[-10, 21.4], [-10, 21.4], [-10, 21.4], [-10, 21.4], [-10, 21.4], [-10, 21.4], [45, 101.2]]
/** One leader wears gold; players tied for first each wear silver. */
const CROWN_GOLD = '#DBE90AFF'
const CROWN_SILVER = '#E8EDF2FF'
const CROWN_BOB_AMPLITUDE = 6
const CROWN_BOB_SPEED = 2.5
const LOSER_DIM_ALPHA = 0.5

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
/** Screen shake: a damped wobble, at most 14 units (a few pixels on a phone) and 0.5°. */
const SHAKE: Keyframe[] = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
  const d = Math.pow(0.62, k) * (k === 0 || k === 8 ? 0 : 1)
  const s = k % 2 ? 1 : -1
  return { transform: `translate(${s * 14 * d}px, ${-s * 7 * d}px) rotate(${s * 0.5 * d}deg)` }
})
const PHASE_LABELS: Record<Exclude<Phase, 'metric1' | 'metric2'>, StringKey> = {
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
 * The swatches are the bars' own sprites.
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

  // OnEnable: rows, round and game-over are resolved once per visit.
  const [{ rows, round, gameOver, metrics }] = useState(() => ({
    rows: buildRows(game),
    round: game.currentRound,
    gameOver: M.isGameOver(game),
    metrics: game.selectedMetrics,
  }))
  const showOld = round > 1
  const [incrementers, setIncrementers] = useState<(string | null)[]>(() => rows.map(() => null))
  // Everyone tied for first: the crowned leaders, and the winners once the game is over.
  const [leaders, setLeaders] = useState<number[]>([])
  const [winners, setWinners] = useState<number[]>([])
  const t = useT()
  const lang = useLang()
  // The animation reads the current language as each phase starts.
  const tRef = useRef(t)
  tRef.current = t
  const cols = useRef<ColumnRefs[]>(
    rows.map(() => ({ old: null, group: null, corr: null, score: null, total: null, incrementer: null, lastTotal: null })),
  )
  const crownRefs = useRef<(HTMLDivElement | null)[]>([])

  // ApplyAllBarsAndCounters: stacked bars share one pixel budget (the 500 mark), so a player
  // past it stays pinned at the top while the counter keeps climbing.
  const apply = (v: AnimValues) => {
    cols.current.forEach((c, i) => {
      let budget = BAR_CONTAINER_HEIGHT
      const take = (points: number) => {
        const h = Math.min(Math.max(points * PIXELS_PER_POINT, 0), Math.max(0, budget))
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
    // A tap anywhere skips to the end (Unity: holding sped it up). Taps on the button still work.
    let skipped = false
    const skip = () => {
      if (skipped) return
      skipped = true
      calloutAnim.current?.cancel()
      calloutAnim.current = null
      for (const a of shakeEl.current?.getAnimations() ?? []) a.cancel()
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
          if (phase !== 'metric1' && phase !== 'metric2') return t(PHASE_LABELS[phase])
          const metric = metrics[phase === 'metric1' ? 0 : 1]
          return metric ? t('Score_metric', t(METRIC_NAMES[metric])) : ''
        },
        callout: (text) => calloutRef.current(text),
        impact: () => impactRef.current(),
      },
      () => skipped,
      ctrl.signal,
    ).then(() => {
      if (ctrl.signal.aborted) return
      // The leaders are crowned every round; the victory treatment only once the game is over.
      const leads = leadingRows(rows)
      setLeaders(leads)
      if (gameOver) setWinners(leads)
    })
    return () => {
      ctrl.abort()
      window.removeEventListener('pointerdown', skip, true)
    }
  }, [rows, metrics, gameOver])

  // Leader crown bob (unscaled time; not affected by fast-forward).
  const bobTime = useRef(0)
  useFrame((dt) => {
    bobTime.current += dt
    const offset = Math.sin(bobTime.current * CROWN_BOB_SPEED) * CROWN_BOB_AMPLITUDE
    for (const crown of crownRefs.current) if (crown) crown.style.transform = `translateY(${-offset}px)`
  }, leaders.length > 0)

  // Once the game is over the caption names the winners (in the current language). While the
  // scores come in it stays empty: each phase is named by the callout in the middle instead.
  const caption = winners.length
    ? t(winners.length > 1 ? 'Score_tie_wins' : 'Score_wins', listNames(lang, winners.map((i) => rows[i].player.name)))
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
        <Rect pos={[0, 785]} size={[1108, 215]} scale={0.8}>
          <Img size={header.size} sprite={header.sprite} preserve />
        </Rect>
        <BarKey />
        {/* Shrinks to fit when a tie names several winners. */}
        <Text a={[0, 0.5, 1, 0.5]} pos={[0, 572]} size={[0, 119.73]} auto={[40, 75]} color="#282828FF">
          {caption}
        </Text>

        {/* Marker lines every 50 points, labelled every 100 (CanvasGroup alpha 0.5). */}
        <Rect a={[0, 0.5, 1, 0.5]} pos={[0, 78.68]} size={[0, 1100]} style={{ opacity: 0.5 }}>
          {Array.from({ length: 11 }, (_, k) => {
            const value = k * MARKER_STEP
            return (
              <Rect key={k} a={[0.5, 0, 0.5, 0]} pivot={[0.5, 0]} pos={[0, k * MARKER_PITCH]} size={[800, MARKER_LINE_HEIGHT]}>
                <Img sprite="Line 20_0" />
                {LABELLED_MARKERS.includes(value) && (
                  <Text a={[1, 0.5, 1, 0.5]} pos={[-52.97, -20]} size={[105.93, 50]} fontSize={50} color="#414141FF" align="TopRight">
                    {value}
                  </Text>
                )}
              </Rect>
            )
          })}
        </Rect>

        {/* Player columns (HorizontalLayoutGroup: left pad 100, spacing 25, bottom pad 4). */}
        <Rect a={[0, 0.5, 1, 0.5]} pos={[0, 78.68]} size={[0, 1100]}>
          {rows.map((row, i) => (
            <Rect
              key={row.player.id}
              a={[0, 0, 0, 0]}
              pivot={[0, 0]}
              pos={[COLUMN_X0 + i * COLUMN_PITCH, 4]}
              size={[90, 1100]}
              style={{ opacity: winners.length > 0 && !winners.includes(i) ? LOSER_DIM_ALPHA : 1 }}
            >
              {showOld && <Bar barRef={(el) => void (cols.current[i].old = el)} sprite="Group Score Bar" color={OLD_COLORS[i]} />}
              <Bar barRef={(el) => void (cols.current[i].group = el)} sprite="Group Score Bar" color="#FFFFFFFF" />
              <Bar barRef={(el) => void (cols.current[i].corr = el)} sprite="Corruption Score Bar" color="#FFFFFFFF" />
              <div ref={(el) => void (cols.current[i].score = el)} style={{ position: 'absolute', left: 0, width: 90, height: SCORE_HEIGHT, bottom: 0 }}>
                <Text fontSize={50} color="#2F2F2FFF" align="Top">
                  <span ref={(el) => void (cols.current[i].total = el)} />
                </Text>
                {leaders.includes(i) && (
                  <div ref={(el) => void (crownRefs.current[i] = el)} style={{ position: 'absolute', inset: 0 }}>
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

        {/* Rotated player names (not dimmed: they live outside the column CanvasGroups). */}
        <Rect a={[0, 0.5, 1, 0.5]} pos={[0, -560.66]} size={[0, 178.68]}>
          {rows.map((row, i) => (
            <Text
              key={row.player.id}
              a={[0, 1, 0, 1]}
              pos={[145 + i * COLUMN_PITCH, -90]}
              size={[150, 100]}
              rot={70}
              font="Liberation"
              bold
              fontSize={36}
              color="#282728FF"
              align="Right"
            >
              {row.player.name}
            </Text>
          ))}
        </Rect>

        <Button3D
          pos={[0, -750]}
          size={[750, 200]}
          label={t(gameOver ? 'New_game' : 'Next_round')}
          text={{ margin: [50.093, 0, 46.515, 0] }}
          onClick={onRoundButton}
        />

        {/* The phase being added, big in the middle of the screen (hidden between phases). */}
        <Rect ref={calloutEl} pos={[0, 120]} size={[979, 320]} style={{ opacity: 0, pointerEvents: 'none' }}>
          <Callout key={calloutText} text={calloutText} />
        </Rect>
      </div>
    </Screen>
  )
}
