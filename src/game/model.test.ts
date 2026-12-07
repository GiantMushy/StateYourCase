import { describe, expect, it } from 'vitest'
import { loadCorruptions, loadTopics } from './database'
import * as M from './model'

const mkGame = () => {
  const g = M.createGameData(loadTopics(), loadCorruptions())
  ;['Anna', 'Bjarki', 'Thor', 'Gunna', 'Siggi', 'Lilja', 'Dóri'].forEach((n, i) => M.addPlayer(g, i, n))
  const g1 = M.createGroup(g, 'Group 1')
  const g2 = M.createGroup(g, 'Group 2')
  ;[1, 3, 5].forEach((id) => (g.players[id].groupId = g1.id))
  ;[2, 4, 6].forEach((id) => (g.players[id].groupId = g2.id))
  return g
}

describe('database', () => {
  it('loads topics and corruptions from the CSVs', () => {
    const topics = loadTopics()
    expect(topics.length).toBeGreaterThan(20)
    expect(topics.find((t) => t.id === 38)).toMatchObject({ type: 'Versus', optionA: 'Coffee', pack: 'Default' })
    const corruptions = loadCorruptions()
    expect(corruptions.find((c) => c.id === 10)).toMatchObject({ type: 'Speech', points: 40 })
    expect(corruptions.every((c) => c.type !== 'Civilian')).toBe(true)
  })
})

describe('scoring', () => {
  it('DM is the lowest id unless overridden', () => {
    const g = mkGame()
    expect(M.dmId(g)).toBe(0)
    g.dmIdOverride = 3
    expect(M.dmId(g)).toBe(3)
  })

  it('corruption toggle tracks score and gross corruption', () => {
    const g = mkGame()
    g.players[1].corruptionId = 10
    M.setCorruptionCompleted(g, 1, true)
    expect(g.players[1]).toMatchObject({ score: 40, roundCorruptionScore: 40 })
    M.setCorruptionCompleted(g, 1, false)
    expect(g.players[1]).toMatchObject({ score: 0, roundCorruptionScore: 0 })
  })

  it('correct accusation steals points and reverses a completed corruption', () => {
    const g = mkGame()
    g.players[5].corruptionId = 44 // 160 pts betrayal
    M.setCorruptionCompleted(g, 5, true)
    M.resolveCorrectAccusation(g, 4, 5)
    expect(g.players[4]).toMatchObject({ stolenScore: 160, score: 160, hasAccused: true })
    expect(g.players[5]).toMatchObject({ score: 0, roundCorruptionScore: 0, isAccused: true })
    // Accused players can no longer complete their corruption.
    M.setCorruptionCompleted(g, 5, true)
    expect(g.players[5].score).toBe(0)
  })

  it('incorrect accusation costs the configured penalty', () => {
    const g = mkGame()
    M.resolveIncorrectAccusation(g, 2)
    expect(g.players[2]).toMatchObject({ penaltyScore: 20, score: -20, hasAccused: true })
  })

  it('metric awards double with only two groups', () => {
    const g = mkGame()
    M.applyMetricBallot(g, [1, 1])
    expect(g.groups[1]).toMatchObject({ metric1Score: 70, metric2Score: 70, score: 140 })
  })

  it('commits round scores into oldScore and resets counters', () => {
    const g = mkGame()
    M.applyMetricBallot(g, [1, 0])
    g.players[2].corruptionId = 11
    M.setCorruptionCompleted(g, 2, true)
    M.commitRoundScores(g)
    expect(g.players[2].oldScore).toBe(70 + 60)
    expect(g.players[1].oldScore).toBe(70)
    expect(g.players[2].score).toBe(0)
    expect(g.groups[0].score).toBe(0)
  })
})

describe('group voting', () => {
  const fourGroups = () => {
    const g = M.createGameData([], loadCorruptions())
    ;['DM', 'A', 'B', 'C', 'D'].forEach((n, i) => M.addPlayer(g, i, n))
    for (let i = 1; i <= 4; i++) {
      const grp = M.createGroup(g, `G${i}`)
      g.players[i].groupId = grp.id
    }
    return g
  }

  it('awards 100/75/50 to the top three of four groups', () => {
    const g = fourGroups()
    M.applyGroupBallot(g, [1, 2, 3]) // G2 3, G3 2, G4 1
    M.applyGroupBallot(g, [1, 3, 0])
    M.finalizeGroupVoting(g)
    expect(g.groups[1].voteScore).toBe(100)
    expect(g.groups[3].voteScore).toBe(75)
    expect(g.groups[2].voteScore).toBe(50)
    expect(g.groups[0].voteScore).toBe(0)
    expect(Object.values(g.groups).every((x) => x.votingPhasePoints === 0)).toBe(true)
  })

  it('a completed zero-votes betrayal wipes the group vote points', () => {
    const g = fourGroups()
    const betrayal = g.corruptions.find((c) => c.requiresZeroGroupVotes)
    if (!betrayal) return
    g.players[2].corruptionId = betrayal.id
    M.setCorruptionCompleted(g, 2, true)
    M.applyGroupBallot(g, [1, 2, 3])
    M.finalizeGroupVoting(g)
    expect(g.groups[1].voteScore).toBe(75) // G3 wins instead of G2
  })
})

describe('corruption assignment', () => {
  it('never assigns to the DM, never repeats, and covers at least 25%', () => {
    const g = mkGame()
    for (let round = 0; round < 3; round++) {
      M.assignCorruptionsToPlayers(g)
      expect(g.players[0].corruptionId).toBe(-1)
      const assigned = M.nonDmPlayers(g).filter((p) => p.corruptionId >= 0)
      expect(assigned.length).toBeGreaterThanOrEqual(Math.floor(6 * 0.25))
    }
    expect(new Set(g.usedCorruptionIds).size).toBe(g.usedCorruptionIds.length)
  })
})

describe('topics', () => {
  it('draws unseen topics and resets a type when exhausted', () => {
    const g = mkGame()
    const n = g.topics.filter((t) => t.type === 'Versus' && t.pack === 'Default').length
    const seen = new Set<number>()
    for (let i = 0; i < n; i++) seen.add(M.getRandomTopic(g, 'Versus', 2)!.id)
    expect(seen.size).toBe(n)
    expect(M.getRandomTopic(g, 'Versus', 2)).not.toBeNull()
  })
})

describe('DM shuffle', () => {
  const soloGame = () => {
    const g = M.createGameData(loadTopics(), loadCorruptions())
    ;['Anna', 'Bjarki', 'Thor', 'Gunna'].forEach((n, i) => M.addPlayer(g, i, n))
    g.dmIdOverride = 0
    for (const id of [1, 2, 3]) g.players[id].groupId = M.createGroup(g, g.players[id].name).id
    return g
  }

  it('never picks the current DM', () => {
    const g = soloGame()
    for (const r of [0, 0.5, 0.99]) expect(M.pickNextDm(g, () => r)).not.toBe(0)
  })

  it('old DM takes over the new DM’s team, renaming a team named after its player', () => {
    const g = soloGame()
    g.groups[1].name = 'The Owls'
    M.swapDm(g, 2)
    expect(M.dmId(g)).toBe(2)
    expect(g.players[2].groupId).toBe(-1)
    expect(g.players[0].groupId).toBe(1)
    expect(g.groups[1].name).toBe('The Owls')
    M.swapDm(g, 1)
    expect(g.players[2].groupId).toBe(0)
    expect(g.groups[0].name).toBe('Thor')
  })
})

describe('vote placement', () => {
  /** n solo groups (players 1..n), DM 0. */
  const groups = (n: number) => {
    const g = M.createGameData(loadTopics(), loadCorruptions())
    for (let i = 0; i <= n; i++) M.addPlayer(g, i, `P${i}`)
    for (let i = 1; i <= n; i++) g.players[i].groupId = M.createGroup(g, `G${i}`).id
    return g
  }
  const votes = (g: M.GameData) => M.groupList(g).map((x) => x.voteScore)

  it('three teams voting in a circle all tie for first (Unity: group order decided)', () => {
    const g = groups(3)
    M.applyGroupBallot(g, [1, 2])
    M.applyGroupBallot(g, [2, 0])
    M.applyGroupBallot(g, [0, 1])
    M.finalizeGroupVoting(g)
    expect(votes(g)).toEqual([75, 75, 75])
  })

  it('tied teams share a place; the next team takes the place after them', () => {
    const g = groups(4)
    M.applyGroupBallot(g, [0, 1, 2])
    M.applyGroupBallot(g, [1, 0, 3])
    M.applyGroupBallot(g, [0, 1, 3])
    M.finalizeGroupVoting(g)
    // 8, 7, 1, 2 → first, second, (none), third.
    expect(votes(g)).toEqual([100, 75, 0, 50])
    const h = groups(4)
    M.applyGroupBallot(h, [0, 1, 2])
    M.applyGroupBallot(h, [1, 0, 3])
    // 5, 5, 1, 1 → both tied for first get 100; both tied for third get 50.
    M.finalizeGroupVoting(h)
    expect(votes(h)).toEqual([100, 100, 50, 50])
  })

  it('a team nobody voted for gets no placement, and Corruptions off doubles the points', () => {
    const g = groups(4)
    M.applyGroupBallot(g, [2, 0])
    M.finalizeGroupVoting(g, 2)
    expect(votes(g)).toEqual([150, 0, 200, 0])
  })

  it('the third metric pick (Best Overall) and the doubling stack', () => {
    const g = groups(4)
    M.applyMetricBallot(g, [0, 0, 3], true, 2)
    const [first, , , fourth] = M.groupList(g)
    expect(first).toMatchObject({ metric1Score: 140, metric2Score: 140, score: 280 })
    expect(fourth).toMatchObject({ metric3Score: 140, score: 140 })
  })
})

describe('no negative scores', () => {
  it('a penalty takes a player to zero, not below, and the next round starts from zero', () => {
    const g = mkGame()
    M.resolveIncorrectAccusation(g, 1)
    expect(M.playerGameTotal(g, g.players[1])).toBe(0)
    M.commitRoundScores(g)
    expect(g.players[1].oldScore).toBe(0)
  })
})

describe('DM Shuffle', () => {
  it('never picks a DM twice until everyone has been DM', () => {
    const g = M.createGameData(loadTopics(), loadCorruptions())
    ;['A', 'B', 'C', 'D'].forEach((n, i) => M.addPlayer(g, i, n))
    g.dmIdOverride = 0
    g.dmHistory = [0]
    for (const id of [1, 2, 3]) g.players[id].groupId = M.createGroup(g, g.players[id].name).id
    let rng = 0
    const next = () => (rng = (rng + 0.37) % 1)
    for (let round = 0; round < 3; round++) M.swapDm(g, M.pickNextDm(g, next))
    expect(new Set(g.dmHistory).size).toBe(4)
    M.swapDm(g, M.pickNextDm(g, next))
    expect(g.dmHistory).toHaveLength(5)
  })
})
