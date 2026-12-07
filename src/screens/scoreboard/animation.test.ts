import { describe, expect, it } from 'vitest'
import { loadCorruptions, loadTopics } from '../../game/database'
import * as M from '../../game/model'
import { BAR_CONTAINER_HEIGHT, MAX_SCORE, buildRows, markerSteps, runScoreboardAnimation, scaleFor, type AnimValues } from './animation'

const values = (old: number[], group: number[], corr: number[]) => ({ old, group, corr })

describe('scoreboard scale', () => {
  it('stays at 500 until a bar passes it', () => {
    expect(scaleFor(values([100, 450], [40, 0], [0, 50]))).toBe(MAX_SCORE)
  })

  it('stretches to the tallest bar past 500, so it stays at the top', () => {
    expect(scaleFor(values([400, 300], [150, 0], [60, 20]))).toBe(610)
  })

  it('draws each part of a bar as at least 0', () => {
    expect(scaleFor(values([-80, 0], [560, 0], [0, 0]))).toBe(560)
  })

  it('keeps Unity markers at 500 and spreads them out as the scale grows', () => {
    expect(markerSteps(500)).toEqual({ line: 50, label: 100 })
    expect(markerSteps(800)).toEqual({ line: 100, label: 200 })
    expect(markerSteps(1600)).toEqual({ line: 250, label: 500 })
    for (const scale of [500, 650, 707, 900, 1400, 2000, 4000]) {
      const { label } = markerSteps(scale)
      expect((label * BAR_CONTAINER_HEIGHT) / scale).toBeGreaterThanOrEqual(140)
    }
  })
})

describe('scoreboard rows', () => {
  /** DM Anna; The Owls (Bjarki, Gunna, Siggi), Group 2 (Thor) and Team Lilja (Lilja, Dóri). */
  const mkGame = () => {
    const g = M.createGameData(loadTopics(), loadCorruptions())
    ;['Anna', 'Bjarki', 'Thor', 'Gunna', 'Siggi', 'Lilja', 'Dóri'].forEach((n, i) => M.addPlayer(g, i, n))
    g.dmIdOverride = 0
    ;[['The Owls', [1, 3, 4]], ['Group 2', [2]], ['Team Lilja', [5, 6]]].forEach(([name, ids]) => {
      const group = M.createGroup(g, name as string)
      for (const id of ids as number[]) g.players[id].groupId = group.id
    })
    return g
  }

  it('one column per player by default', () => {
    expect(buildRows(mkGame()).map((r) => r.name)).toEqual(['Bjarki', 'Thor', 'Gunna', 'Siggi', 'Lilja', 'Dóri'])
  })

  it('by team: one column per team, a one-player team named after its player', () => {
    const g = mkGame()
    M.applyMetricBallot(g, [0, 2])
    const rows = buildRows(g, { byTeam: true })
    expect(rows.map((r) => [r.name, r.actualTotal])).toEqual([
      ['The Owls', 35],
      ['Thor', 0],
      ['Team Lilja', 35],
    ])
    expect(new Set(rows.map((r) => r.key)).size).toBe(3)
  })
})

describe('scoreboard rows with DM Shuffle', () => {
  it('include the DM, who may be the one winning', () => {
    const g = M.createGameData(loadTopics(), loadCorruptions())
    ;['Anna', 'Bjarki', 'Thor'].forEach((n, i) => M.addPlayer(g, i, n))
    g.dmIdOverride = 1
    g.players[1].oldScore = 300
    for (const id of [0, 2]) g.players[id].groupId = M.createGroup(g, g.players[id].name).id
    const rows = buildRows(g, { withDm: true })
    expect(rows.map((r) => [r.name, r.actualTotal])).toEqual([['Anna', 0], ['Bjarki', 300], ['Thor', 0]])
  })
})

describe('score reveal', () => {
  it('a penalty can show a total below zero, which then climbs back to 0', async () => {
    const g = M.createGameData(loadTopics(), loadCorruptions())
    ;['Anna', 'Bjarki', 'Thor'].forEach((n, i) => M.addPlayer(g, i, n))
    for (const id of [1, 2]) g.players[id].groupId = M.createGroup(g, g.players[id].name).id
    M.resolveIncorrectAccusation(g, 1)
    const rows = buildRows(g)
    expect(rows[0].actualTotal).toBe(0)
    const totals: number[][] = []
    await runScoreboardAnimation(
      rows,
      { apply: (v: AnimValues) => totals.push([...v.totals]), setIncrementers: () => {}, phaseLabel: () => '', callout: () => {}, impact: () => {} },
      () => true,
      new AbortController().signal,
    )
    expect(Math.min(...totals.map((t) => t[0]))).toBe(-20)
    expect(totals[totals.length - 1]).toEqual([0, 0])
  })
})
