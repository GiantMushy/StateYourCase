// Score data + the phased bar animation of Unity ScoreboardController, written as an async
// "coroutine" so it reads like the C# (yield return null => await frame()). Visual output is
// pushed through an `apply` callback so bars update imperatively, without React renders.
import * as M from '../../game/model'
import type { Player } from '../../game/types'
import { clamp01, easeInOutCubic, easeOutCubic } from '../../ui/anim'

// Inspector values (ScoreboardController on the Scoreboard panel).
/** The scale's least top: 500 points fill the column, as in Unity. */
export const MAX_SCORE = 500
/** barContainerHeight is 0 in the scene, so Unity auto-detects 0.9 × the 1100-unit column. */
export const BAR_CONTAINER_HEIGHT = 990

/**
 * Not in Unity, where the game ended at 500 and a bar past it was cut off: once a bar passes 500
 * the scale stretches to it, so the leader stays at the top while everyone else's bar (and the
 * marker lines) shrink to match. Bars are drawn as their parts, each at least 0.
 */
export function scaleFor(v: Pick<AnimValues, 'old' | 'group' | 'corr'>) {
  const pos = (x: number) => Math.max(0, x)
  return Math.max(MAX_SCORE, ...v.old.map((o, i) => pos(o) + pos(v.group[i]) + pos(v.corr[i])))
}

/** The highest the scale gets during the reveal: the bars only grow until the penalties. */
export function peakScale(rows: Row[]) {
  return scaleFor({
    old: rows.map((r) => r.oldScore),
    group: rows.map((r) => r.voteScore + r.metric1Score + r.metric2Score + r.metric3Score),
    corr: rows.map((r) => r.player.roundCorruptionScore + r.player.stolenScore),
  })
}

/** Marker spacing (points between lines, between labelled lines), widened as the scale grows. */
const MARKER_STEPS: readonly (readonly [number, number])[] = [[50, 100], [100, 200], [250, 500], [500, 1000], [1000, 2000], [2500, 5000]]
/** Labels at least this far apart (canvas units); at 500 points, 100-point labels are 198 apart. */
const MIN_LABEL_GAP = 140

export function markerSteps(scale: number) {
  const fit = MARKER_STEPS.find(([, label]) => (label * BAR_CONTAINER_HEIGHT) / scale >= MIN_LABEL_GAP)
  const [line, label] = fit ?? MARKER_STEPS[MARKER_STEPS.length - 1]
  return { line, label }
}
const INITIAL_HOLD_DELAY = 0.25
/** Not in Unity: each phase is first named in the middle of the screen, for this long… */
export const CALLOUT_HOLD = 0.85
/** …then lands ("bam": the callout punches out, the screen shakes) and the bars shoot up. */
const PER_PHASE_DURATION = 0.4
const INTER_PHASE_DELAY = 0.45
const DEDUCT_DURATION = 0.5
/** Not in Unity: a total that a penalty took below zero shows for this long… */
const FLOOR_HOLD = 0.7
/** …then climbs back to zero (nobody goes negative). */
const FLOOR_CLIMB = 0.4

export interface Row {
  /** React key: one per player, or per team when the board shows teams. */
  key: string
  /** The column's name: the player's, or the team's. */
  name: string
  /** The player, or a team's first member (every member has the same score: see buildRows). */
  player: Player
  voteScore: number
  metric1Score: number
  metric2Score: number
  /** The DM's Best Overall pick (Team Voting off, 4+ teams). */
  metric3Score: number
  oldScore: number
  /** Where the total ends: never below zero. */
  actualTotal: number
  penalty: number
  /** Points lost by being correctly accused: applied silently at the end. */
  accusedLoss: number
}

function rowOf(g: M.GameData, p: Player, key: string, name: string): Row {
  const grp = g.groups[p.groupId]
  const groupScore = grp?.score ?? 0
  const gross = p.oldScore + groupScore + p.roundCorruptionScore + p.stolenScore
  const actual = p.oldScore + groupScore + p.score
  return {
    key,
    name,
    player: p,
    voteScore: grp?.voteScore ?? 0,
    metric1Score: grp?.metric1Score ?? 0,
    metric2Score: grp?.metric2Score ?? 0,
    metric3Score: grp?.metric3Score ?? 0,
    oldScore: p.oldScore,
    actualTotal: Math.max(0, actual),
    penalty: p.penaltyScore,
    accusedLoss: Math.max(0, gross - actual - p.penaltyScore),
  }
}

/**
 * BuildRows: non-DM players in id order, at most seven slots. With `withDm` (DM Shuffle; not in
 * Unity) the DM too, at most eight: everyone is a player who scores in other rounds, and the
 * winner can be this round's DM. With `byTeam` (not in Unity), one column per team instead,
 * named after the team, or after its player for a one-player team. The board shows teams when
 * nothing can split a team's members: with Corruptions off nobody earns, steals or loses points
 * alone (no corruptions, no accusations), and the teams stay the same all game unless DM Shuffle
 * moves players between the DM and a team.
 */
export function buildRows(g: M.GameData, { byTeam = false, withDm = false } = {}): Row[] {
  if (withDm) return M.playerList(g).slice(0, 8).map((p) => rowOf(g, p, `p${p.id}`, p.name))
  if (!byTeam) return M.nonDmPlayers(g).slice(0, 7).map((p) => rowOf(g, p, `p${p.id}`, p.name))
  return M.groupList(g)
    .flatMap((grp) => {
      const members = M.playersInGroup(g, grp.id)
      if (!members.length) return []
      const solo = members.length === 1
      return [rowOf(g, members[0], solo ? `p${members[0].id}` : `g${grp.id}`, solo ? members[0].name : grp.name)]
    })
    .slice(0, 7)
}

/** Animated per-row values (score points, not pixels). */
export interface AnimValues {
  old: number[]
  group: number[]
  corr: number[]
  /** Deduction no bar could absorb; drives the total counter below zero. */
  overflow: number[]
  totals: number[]
}

export interface AnimCallbacks {
  apply: (v: AnimValues) => void
  /** Per-row incrementer text, or null to hide it. */
  setIncrementers: (texts: (string | null)[]) => void
  /** The phase's name, in the current language. */
  phaseLabel: (phase: Phase) => string
  /** The phase's name, big in the middle of the screen; null punches it out as the points land. */
  callout: (text: string | null) => void
  /** The points land: a short screen shake. */
  impact: () => void
  /** The bars start moving for `seconds`, by `amounts` per row; `down` for a deduction (for sound). */
  grow?: (seconds: number, amounts: number[], down: boolean) => void
  /** A total below zero starts climbing back to it (for sound). */
  climb?: () => void
}

export type Phase = 'votes' | 'metric1' | 'metric2' | 'metric3' | 'corruptions' | 'stolen' | 'penalties'

/** The rows sharing the highest actual total: one leader, or everyone tied for first (Unity crowned only the first of them). */
export function leadingRows(rows: Row[]) {
  const best = Math.max(...rows.map((r) => r.actualTotal))
  return rows.flatMap((r, i) => (r.actualTotal === best ? [i] : []))
}

/**
 * Runs RunScoreboardAnimation. Once `isSkipped()` (a tap anywhere; Unity sped up while held) the
 * rest plays out at once, without callouts or shakes. Resolves when finished; never resolves once
 * `signal` is aborted (the coroutine just stops).
 */
export async function runScoreboardAnimation(rows: Row[], cb: AnimCallbacks, isSkipped: () => boolean, signal: AbortSignal) {
  const n = rows.length
  let last = performance.now()
  const SKIP = 1e6
  const frame = () =>
    isSkipped()
      ? new Promise<number>((resolve) => void (!signal.aborted && resolve(SKIP)))
      : new Promise<number>((resolve) =>
          requestAnimationFrame((now) => {
            if (signal.aborted) return
            const dt = Math.min((now - last) / 1000, 1 / 3)
            last = now
            resolve(isSkipped() ? SKIP : dt)
          }),
        )
  /** Names the phase, holds, then lands it. */
  const announce = async (text: string) => {
    if (isSkipped()) return
    cb.callout(text)
    await wait(CALLOUT_HOLD)
    if (isSkipped()) return
    cb.callout(null)
    cb.impact()
  }
  const wait = async (seconds: number) => {
    for (let t = 0; t < seconds; ) t += await frame()
  }

  // Init: old score pre-filled, everything else at 0, total = oldScore.
  const v: AnimValues = {
    old: rows.map((r) => r.oldScore),
    group: rows.map(() => 0),
    corr: rows.map(() => 0),
    overflow: rows.map(() => 0),
    totals: rows.map((r) => r.oldScore),
  }
  const recompute = (i: number) => (v.totals[i] = Math.round(v.old[i] + v.group[i] + v.corr[i] - v.overflow[i]))
  const hideIncrementers = () => cb.setIncrementers(rows.map(() => null))
  const showIncrementers = (amounts: number[], deduction: boolean) =>
    cb.setIncrementers(amounts.map((a) => (a > 0 ? `${deduction ? '-' : '+'}${a}` : null)))

  hideIncrementers()
  cb.apply(v)
  await wait(INITIAL_HOLD_DELAY)

  const addToBar = async (bar: 'group' | 'corr', delta: number[]) => {
    if (!isSkipped()) cb.grow?.(PER_PHASE_DURATION, delta, false)
    const start = [...v[bar]]
    const set = (eased: number) => {
      for (let i = 0; i < n; i++) {
        v[bar][i] = start[i] + delta[i] * eased
        recompute(i)
      }
      cb.apply(v)
    }
    for (let t = 0; t < PER_PHASE_DURATION; ) {
      t += await frame()
      set(easeOutCubic(clamp01(t / PER_PHASE_DURATION)))
    }
    set(1)
  }

  // Drains Group, then Corruption, then Old; the remainder overflows into the counter.
  const deduct = async (amounts: number[]) => {
    if (!isSkipped()) cb.grow?.(DEDUCT_DURATION, amounts, true)
    const start = { group: [...v.group], corr: [...v.corr], old: [...v.old] }
    const cascade = (i: number, amount: number) => {
      let remaining = amount
      for (const bar of ['group', 'corr', 'old'] as const) {
        const after = Math.max(0, start[bar][i] - remaining)
        remaining -= start[bar][i] - after
        v[bar][i] = after
      }
      v.overflow[i] = remaining
      recompute(i)
    }
    const set = (eased: number) => {
      for (let i = 0; i < n; i++) if (amounts[i] > 0) cascade(i, amounts[i] * eased)
      cb.apply(v)
    }
    for (let t = 0; t < DEDUCT_DURATION; ) {
      t += await frame()
      set(easeInOutCubic(clamp01(t / DEDUCT_DURATION)))
    }
    set(1)
  }

  const phases: { phase: Phase; bar: 'group' | 'corr'; delta: number[] }[] = [
    { phase: 'votes', bar: 'group', delta: rows.map((r) => r.voteScore) },
    { phase: 'metric1', bar: 'group', delta: rows.map((r) => r.metric1Score) },
    { phase: 'metric2', bar: 'group', delta: rows.map((r) => r.metric2Score) },
    { phase: 'metric3', bar: 'group', delta: rows.map((r) => r.metric3Score) },
    { phase: 'corruptions', bar: 'corr', delta: rows.map((r) => r.player.roundCorruptionScore) },
    // Stolen points stack into the corruption bar.
    { phase: 'stolen', bar: 'corr', delta: rows.map((r) => r.player.stolenScore) },
  ]
  for (const phase of phases) {
    if (!phase.delta.some((d) => d !== 0)) continue
    await announce(cb.phaseLabel(phase.phase))
    showIncrementers(phase.delta, false)
    await addToBar(phase.bar, phase.delta)
    await wait(INTER_PHASE_DELAY)
    hideIncrementers()
  }

  const penalties = rows.map((r) => r.penalty)
  const penalised = penalties.some((p) => p !== 0)
  if (penalised) {
    await announce(cb.phaseLabel('penalties'))
    showIncrementers(penalties, true)
    await deduct(penalties)
  }

  // accusedLoss is parked on the overflow so the total reaches actualTotal without a flash;
  // the corruption bar keeps showing the gross value.
  rows.forEach((r, i) => {
    if (r.accusedLoss > 0) {
      v.overflow[i] += r.accusedLoss
      recompute(i)
    }
  })
  cb.apply(v)

  // Nobody goes below zero (not in Unity): a total a penalty took under zero shows, with its
  // "-N", for a moment, then climbs back to 0.
  const under = rows.map((_, i) => v.totals[i] < 0)
  if (under.some(Boolean)) {
    await wait(FLOOR_HOLD)
    if (!isSkipped()) cb.climb?.()
    const from = [...v.overflow]
    // Total = bars − overflow, so an overflow equal to the bars puts the total at zero.
    const to = rows.map((_, i) => (under[i] ? v.old[i] + v.group[i] + v.corr[i] : from[i]))
    const set = (eased: number) => {
      for (let i = 0; i < n; i++) {
        v.overflow[i] = from[i] + (to[i] - from[i]) * eased
        recompute(i)
      }
      cb.apply(v)
    }
    for (let t = 0; t < FLOOR_CLIMB; ) {
      t += await frame()
      set(easeOutCubic(clamp01(t / FLOOR_CLIMB)))
    }
    set(1)
  }
  if (penalised) hideIncrementers()
}
