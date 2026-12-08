import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as M from './model'
import { DEFAULT_SETTINGS, isOn, keepsTopic, loadSettings, SETTINGS_KEY, useGame } from './store'

const initial = useGame.getState()

/** DM Anna (0); groups by player ids, named Group 1, 2, … */
function seat(groups: number[][]) {
  useGame.setState((s) => {
    const g = s.game
    ;['Anna', 'Bjarki', 'Thor', 'Gunna', 'Siggi', 'Lilja', 'Dóri'].forEach((n, i) => M.addPlayer(g, i, n))
    g.dmIdOverride = 0
    groups.forEach((ids, i) => {
      const group = M.createGroup(g, `Group ${i + 1}`)
      ids.forEach((id) => (g.players[id].groupId = group.id))
    })
    g.currentTopic = g.topics[0]
  })
}

beforeEach(() => {
  useGame.setState({ ...initial, settings: { ...DEFAULT_SETTINGS } }, true)
})

describe('settings', () => {
  it('Morfís holds four rules off and gives them back when turned off', () => {
    const { setSetting } = useGame.getState()
    expect(setSetting('morfis', true)).toBe(true)
    const on = (key: Parameters<typeof isOn>[1]) => isOn(useGame.getState().settings, key)
    expect(['metrics', 'corruptions', 'teamVoting', 'topicRotation'].map((k) => on(k as never))).toEqual([false, false, false, false])
    expect(on('dmShuffle')).toBe(false)
    expect(setSetting('metrics', false)).toBe(false)
    setSetting('morfis', false)
    expect(on('metrics') && on('corruptions') && on('teamVoting') && on('topicRotation')).toBe(true)
  })

  it('counts stay within 1 to 5', () => {
    const { setCount } = useGame.getState()
    setCount('rounds', 9)
    setCount('timerMinutes', 0)
    expect(useGame.getState().settings).toMatchObject({ rounds: 5, timerMinutes: 1 })
  })

  it('loads saved settings, keeping defaults for anything missing, out of range or unreadable', () => {
    const store = (text: string | null) => ({ getItem: () => text, setItem: () => {} })
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(loadSettings(store('{nope'))).toEqual(DEFAULT_SETTINGS)
    const saved = loadSettings(store(JSON.stringify({ morfis: true, metrics: 'yes', rounds: 9, timerMinutes: 2, extra: 1 })))
    expect(saved).toEqual({ ...DEFAULT_SETTINGS, morfis: true, rounds: 5, timerMinutes: 2 })
  })

  it('saves every change for the next launch', () => {
    const items = new Map<string, string>()
    const fake = { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) }
    vi.stubGlobal('localStorage', fake)
    try {
      useGame.getState().setSetting('dmShuffle', true)
      useGame.getState().setCount('timerMinutes', 3)
      expect(loadSettings(fake)).toMatchObject({ dmShuffle: true, timerMinutes: 3 })
      expect(items.has(SETTINGS_KEY)).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('locks every setting while a game runs', () => {
    useGame.setState({ settingsLocked: true })
    expect(useGame.getState().setCount('rounds', 4)).toBe(false)
    expect(useGame.getState().setSetting('morfis', true)).toBe(false)
    expect(useGame.getState().settings).toMatchObject({ rounds: 3, morfis: false })
  })

  it('leaves Sound free: never locked, and Morfís does not hold it', () => {
    useGame.setState({ settingsLocked: true })
    expect(useGame.getState().setSetting('sound', false)).toBe(true)
    useGame.setState({ settingsLocked: false })
    useGame.getState().setSetting('morfis', true)
    expect(isOn(useGame.getState().settings, 'sound')).toBe(false)
    expect(useGame.getState().setSetting('sound', true)).toBe(true)
    expect(isOn(useGame.getState().settings, 'sound')).toBe(true)
  })
})

describe('voting', () => {
  it('the teams vote by default when there are three or more', () => {
    seat([[1], [2], [3]])
    useGame.getState().startVotingSequence()
    expect(useGame.getState().mutex).toMatchObject({ name: 'Group 1', next: 'Voting' })
  })

  it('Team Voting off: only the DM votes, on the metrics, worth double, with the phone already in hand', () => {
    seat([[1], [2], [3]])
    useGame.getState().setSetting('teamVoting', false)
    useGame.getState().startVotingSequence()
    expect(useGame.getState()).toMatchObject({ isDMMetricVoting: true, isDMRankVoting: false, dmMetricSlots: 2, screen: 'Voting' })
    useGame.getState().submitMetricBallot([1, 1])
    expect(useGame.getState().game.groups[1].score).toBe(140)
  })

  it('Team Voting off with 4+ teams: the DM also picks the Best Overall', () => {
    seat([[1], [2], [3], [4]])
    useGame.getState().setSetting('teamVoting', false)
    useGame.getState().startVotingSequence()
    expect(useGame.getState().dmMetricSlots).toBe(3)
    useGame.getState().submitMetricBallot([0, 1, 3])
    expect(M.groupList(useGame.getState().game).map((g) => g.score)).toEqual([70, 70, 0, 70])
  })

  it('after the teams vote, the phone goes back to the DM', () => {
    seat([[1], [2], [3]])
    useGame.getState().startVotingSequence()
    for (const ranked of [[1, 2], [2, 0], [0, 1]]) useGame.getState().submitGroupBallot(ranked)
    expect(useGame.getState()).toMatchObject({ screen: 'PlayerMutex', mutex: { name: 'Anna', next: 'Voting' }, dmMetricSlots: 2 })
  })

  it('Corruptions off doubles every vote, and the DM keeps the phone into the DM screen', () => {
    seat([[1], [2], [3]])
    useGame.getState().setSetting('corruptions', false)
    useGame.getState().startCorruptionSequence()
    expect(useGame.getState().screen).toBe('DMDisplay')
    useGame.getState().startVotingSequence()
    for (const ranked of [[1, 2], [2, 0], [0, 1]]) useGame.getState().submitGroupBallot(ranked)
    useGame.getState().submitMetricBallot([2, 2])
    const g = useGame.getState().game
    expect([0, 1, 2].map((id) => g.groups[id].score)).toEqual([150, 150, 150 + 140])
  })

  it('only the DM votes and Metrics off: the DM ranks the teams, scored like a team ballot', () => {
    seat([[1], [2], [3], [4]])
    useGame.getState().setSetting('teamVoting', false)
    useGame.getState().setSetting('metrics', false)
    useGame.getState().startVotingSequence()
    expect(useGame.getState()).toMatchObject({ isDMMetricVoting: false, isDMRankVoting: true })
    useGame.getState().submitDMRankBallot([2, 0, 3])
    const g = useGame.getState().game
    expect([0, 1, 2, 3].map((id) => g.groups[id].voteScore)).toEqual([75, 0, 100, 50])
    expect(useGame.getState().screen).toBe('Scoreboard')
  })

  it('two teams with Metrics off: the DM ranks them (it used to skip to the scores)', () => {
    seat([[1, 3], [2, 4]])
    useGame.getState().setSetting('metrics', false)
    useGame.getState().startVotingSequence()
    expect(useGame.getState().isDMRankVoting).toBe(true)
    useGame.getState().submitDMRankBallot([1, 0])
    expect(useGame.getState().game.groups[1].voteScore).toBe(75)
  })
})

describe('rounds', () => {
  it('the game lasts the set number of rounds, whatever the scores', () => {
    seat([[1], [2]])
    useGame.getState().setCount('rounds', 2)
    useGame.setState((s) => void (s.game.players[1].oldScore = 900))
    expect(M.isGameOver(useGame.getState().game, useGame.getState().settings.rounds)).toBe(false)
    useGame.getState().startNextRound()
    expect(useGame.getState().game.currentRound).toBe(2)
    expect(M.isGameOver(useGame.getState().game, 2)).toBe(true)
  })

  it('Topic Rotation off: later rounds keep the topic and open past Topic Selection', () => {
    seat([[1], [2]])
    useGame.getState().setSetting('topicRotation', false)
    const topic = useGame.getState().game.currentTopic
    useGame.getState().startNextRound()
    expect(keepsTopic(useGame.getState())).toBe(true)
    expect(useGame.getState()).toMatchObject({ screen: 'MetricSelection', game: { currentTopic: topic } })
  })

  it('Morfís: later rounds open on Assign Positions', () => {
    seat([[1], [2]])
    useGame.getState().setSetting('morfis', true)
    useGame.getState().startNextRound()
    expect(useGame.getState().screen).toBe('AssignPositions')
  })

  it('Topic Rotation on: every round picks a topic', () => {
    seat([[1], [2]])
    useGame.getState().startNextRound()
    expect(useGame.getState().screen).toBe('TopicSelection')
  })
})
