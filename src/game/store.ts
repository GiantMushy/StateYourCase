// Global game store — the web equivalent of the Unity GameManager singleton. Screen
// components read from it and call its semantic actions; they never set `screen` directly
// except through `setScreen`, mirroring GameManager.SetState.
import { create } from 'zustand'
import { immer } from 'zustand/middleware/immer'
import { CONFIG } from './config'
import { loadCorruptions, loadTopics } from './database'
import * as M from './model'
import type { GameMode, Language, Metric, NavKind, Pack, Player, Screen, Topic } from './types'

export interface MutexInfo {
  name: string
  /** 'I am ' or 'We are ' — localized at display time. */
  prefix: 'I am ' | 'We are '
  next: Screen
  /** DM Shuffle's new moderator: "Hand the phone to the next DM". */
  nextDm?: boolean
}

/** A group's hand-off says "We are" for a team, "I am" for a one-player group (Unity: always "We are"). */
const groupPrefix = (g: M.GameData, groupId: number): MutexInfo['prefix'] =>
  M.playersInGroup(g, groupId).length > 1 ? 'We are ' : 'I am '

/** Persisted Assign Groups layout (the Unity controller kept its built hierarchy between visits). */
export interface GroupsLayout {
  dmPlayerId: number
  groups: { playerIds: number[]; customName: string }[]
  unassigned: number[]
}

export interface TopicChoice {
  loadedForRound: number
  versus: Topic | null
  scenario: Topic | null
  versusSelected: boolean
  shufflesRemaining: number
}

/** Menu → Game Setup (and the Sound row). Not in Unity; they persist across games and app launches (local storage). */
export interface Settings {
  /** The game's sound effects. Not a rule of the game: never locked, and Morfís leaves it alone. */
  sound: boolean
  /** A plain debate, as in a debate club: holds Metrics, Corruptions, Team Voting and Topic Rotation off. */
  morfis: boolean
  metrics: boolean
  corruptions: boolean
  /** The teams rank each other after the debate. Off, only the DM votes. */
  teamVoting: boolean
  /** A new topic every round. Off, the first round's topic (and each team's side) carries on. */
  topicRotation: boolean
  dmShuffle: boolean
  rounds: number
  /** Each team's turn on the DM screen's timer. */
  timerMinutes: number
}
/** The on/off settings. */
export type SettingKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]
/** The settings counted up and down. */
export type CountKey = 'rounds' | 'timerMinutes'

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  morfis: false,
  metrics: true,
  corruptions: true,
  teamVoting: true,
  topicRotation: true,
  dmShuffle: false,
  rounds: 3,
  timerMinutes: 1,
}
export const COUNT_RANGE: Record<CountKey, readonly [number, number]> = { rounds: [1, 5], timerMinutes: [1, 5] }
/** What Morfís holds off. */
export const MORFIS_OFF: readonly SettingKey[] = ['metrics', 'corruptions', 'teamVoting', 'topicRotation']

/** Where the settings are kept between launches (the web view's local storage, in the apps too). */
export const SETTINGS_KEY = 'stateyourcase.settings'
type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>
const storage = (): KeyValueStore | null => (typeof localStorage === 'undefined' ? null : localStorage)

/**
 * The saved settings, each checked against its type and range; anything missing or unreadable
 * (no storage, private browsing, an older or damaged save) keeps its default.
 */
export function loadSettings(store: KeyValueStore | null = storage()): Settings {
  const settings = { ...DEFAULT_SETTINGS }
  try {
    const saved: unknown = JSON.parse(store?.getItem(SETTINGS_KEY) ?? 'null')
    if (!saved || typeof saved !== 'object') return settings
    const value = (key: keyof Settings) => (saved as Record<string, unknown>)[key]
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = value(key)
      if (key === 'rounds' || key === 'timerMinutes') {
        const [min, max] = COUNT_RANGE[key]
        if (typeof v === 'number' && Number.isFinite(v)) settings[key] = Math.min(max, Math.max(min, Math.round(v)))
      } else if (typeof v === 'boolean') settings[key] = v
    }
  } catch {
    // Unreadable: the defaults.
  }
  return settings
}

function saveSettings(settings: Settings, store: KeyValueStore | null = storage()) {
  try {
    store?.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Storage full or blocked: they last until the app closes, as before.
  }
}

/** Whether a rule is in force. Morfís holds its four off; their own values come back when it is turned off. */
export const isOn = (s: Settings, key: SettingKey) => s[key] && !(s.morfis && MORFIS_OFF.includes(key))

/** Topic Rotation off, after the first round: the topic and the teams' sides carry on, and no screen picks them again. */
export const keepsTopic = (s: { settings: Settings; game: M.GameData }) =>
  s.game.currentRound > 1 && !isOn(s.settings, 'topicRotation')

/** True when every team in the layout has at most one player (required for DM Shuffle). */
export const isSoloLayout = (layout: GroupsLayout | null) => !layout || layout.groups.every((g) => g.playerIds.length <= 1)

export interface Transition {
  id: number
  text: string
  /** Which way the screens travel around the title card. */
  kind: 'newGame' | 'nextRound'
  action: () => void
}

interface Store {
  screen: Screen
  /** Incremented on every setScreen so re-entering the same screen remounts it (Unity OnEnable). */
  screenVisit: number
  /** How the latest screen change moves (read by the shell's ScreenHost). */
  navKind: NavKind
  menuOpen: boolean
  /** Screen background tint (Pack Selection lerps it between pack colours). */
  bgColor: string
  language: Language
  gameMode: GameMode
  ownedPacks: Pack[]
  game: M.GameData
  settings: Settings
  /** Settings are locked from leaving Assign Groups until the game is over or a new game starts. */
  settingsLocked: boolean

  nextPlayerId: number
  groupsLayout: GroupsLayout | null
  topicChoice: TopicChoice
  mutex: MutexInfo | null
  corruptionOrder: number[]
  corruptionIndex: number
  votingGroupOrder: number[]
  votingGroupIndex: number
  isDMMetricVoting: boolean
  /** The DM's metric vote: 2 picks (one per metric), or 3 with Best Overall (Team Voting off, 4+ teams). */
  dmMetricSlots: 2 | 3
  /** The DM ranks the teams, as a team would (Team Voting off, or two teams, with Metrics off). */
  isDMRankVoting: boolean
  /** Every group has debated this round: the DM screen reopens finished (back from Accusations). */
  debateDone: boolean
  transition: Transition | null

  setScreen: (s: Screen, kind?: NavKind) => void
  setMenuOpen: (open: boolean) => void
  setBgColor: (color: string) => void
  setLanguage: (l: Language) => void
  setGameMode: (m: GameMode) => void
  /** Returns false when the change is refused (locked, held off by Morfís, or DM Shuffle with a multi-player team). */
  setSetting: (key: SettingKey, on: boolean) => boolean
  /** Clamped to COUNT_RANGE; refused (false) while locked. */
  setCount: (key: CountKey, value: number) => boolean
  /** Escape hatch for screens that mutate game data directly (always via model.ts helpers). */
  update: (fn: (g: M.GameData) => void) => void

  selectPack: (pack: Pack) => void
  continueAfterPackSelection: () => void
  addPlayer: (name: string) => void
  renamePlayer: (id: number, name: string) => void
  removePlayer: (id: number) => void
  setGroupsLayout: (layout: GroupsLayout | null) => void
  commitGroups: (layout: GroupsLayout, names: string[]) => void
  setTopicChoice: (fn: (t: TopicChoice) => void) => void
  loadTopicsForRound: () => void
  shuffleTopics: () => void
  selectTopic: () => void
  setMetrics: (metrics: Metric[]) => void
  startMutex: (name: string, prefix: MutexInfo['prefix'], next: Screen, kind?: NavKind, nextDm?: boolean) => void
  exitMutex: () => void
  startCorruptionSequence: () => void
  advanceCorruptionSequence: () => void
  /** The DM ends the debate: on to the objections (Accusations), before voting. */
  finishDebate: () => void
  startVotingSequence: () => void
  submitGroupBallot: (rankedGroupIds: number[]) => void
  submitMetricBallot: (slotGroupIds: number[]) => void
  /** The DM's ranking of the teams (slot 1, 2, 3), scored like the teams' votes. */
  submitDMRankBallot: (rankedGroupIds: number[]) => void
  playTransition: (text: string, kind: Transition['kind'], action: () => void) => void
  endTransition: () => void
  startNextRound: () => void
  newGame: () => void
}

const emptyTopicChoice = (): TopicChoice => ({
  loadedForRound: -1,
  versus: null,
  scenario: null,
  versusSelected: true,
  shufflesRemaining: CONFIG.startingShuffles,
})

/** The committed groups as an Assign Groups layout (after a DM Shuffle swap), keeping custom names. */
function layoutOf(g: M.GameData, prev: GroupsLayout | null): GroupsLayout {
  return {
    dmPlayerId: M.dmId(g),
    groups: M.groupList(g).map((grp, i) => ({
      playerIds: M.playersInGroup(g, grp.id).map((p) => p.id),
      customName: prev?.groups[i]?.customName ?? '',
    })),
    unassigned: [],
  }
}

let transitionId = 0

export const useGame = create<Store>()(
  immer((set, get) => {
    const dmPlayer = (): Player => {
      const g = get().game
      return g.players[M.dmId(g)]
    }

    /**
     * The DM's vote. `handOff`: after the teams' votes the phone goes back to the DM; straight from
     * the DM screen or the objections the DM already has it (Unity handed it over regardless).
     */
    const startDMVote = (kind: 'metrics' | 'rank', handOff: boolean) => {
      // Team Voting off with 4+ teams: two picks would leave most teams without points, so the
      // DM also picks the Best Overall.
      const slots = !isOn(get().settings, 'teamVoting') && M.groupList(get().game).length > 3 ? 3 : 2
      set((s) => {
        s.isDMMetricVoting = kind === 'metrics'
        s.isDMRankVoting = kind === 'rank'
        s.dmMetricSlots = slots
      })
      if (handOff) get().startMutex(dmPlayer().name, 'I am ', 'Voting')
      else get().setScreen('Voting')
    }
    /** Votes are worth double with Corruptions off: they are all there is to score. */
    const voteScale = () => (isOn(get().settings, 'corruptions') ? 1 : 2)

    /** Corruptions off: nobody is dealt a corruption. */
    const dealCorruptions = (s: Store) => {
      if (isOn(s.settings, 'corruptions')) M.assignCorruptionsToPlayers(s.game)
      else M.clearPlayerCorruptions(s.game)
    }

    /** The screen a round opens on after Topic Selection (or instead of it, when the topic carries on). */
    const afterTopic = (): Screen => (isOn(get().settings, 'metrics') ? 'MetricSelection' : 'AssignPositions')
    /** Whether the teams vote this round: they do unless Team Voting is off, or there are only two (they'd only vote for each other). */
    const teamsVote = () => isOn(get().settings, 'teamVoting') && M.groupList(get().game).length > 2

    return {
      screen: 'LocalVsOnline',
      screenVisit: 0,
      navKind: 'forward',
      menuOpen: false,
      bgColor: '#48CFCBFF',
      language: 'en',
      gameMode: 'Local',
      ownedPacks: ['Default'],
      game: M.createGameData(loadTopics(), loadCorruptions()),
      settings: loadSettings(),
      settingsLocked: false,

      nextPlayerId: 0,
      groupsLayout: null,
      topicChoice: emptyTopicChoice(),
      mutex: null,
      corruptionOrder: [],
      corruptionIndex: 0,
      votingGroupOrder: [],
      votingGroupIndex: 0,
      isDMMetricVoting: false,
      dmMetricSlots: 2,
      isDMRankVoting: false,
      debateDone: false,
      transition: null,

      setScreen: (screen, kind = 'forward') =>
        set((s) => {
          if (s.menuOpen) return
          s.screen = screen
          s.screenVisit++
          s.navKind = kind
          // The final scoreboard ends the game: settings may change again.
          if (screen === 'Scoreboard' && M.isGameOver(s.game, s.settings.rounds)) s.settingsLocked = false
        }),
      setMenuOpen: (open) => set((s) => void (s.menuOpen = open)),
      setBgColor: (bgColor) => set((s) => void (s.bgColor = bgColor)),
      setLanguage: (language) => set((s) => void (s.language = language)),
      setGameMode: (gameMode) => set((s) => void (s.gameMode = gameMode)),
      setSetting: (key, on) => {
        const { settingsLocked, groupsLayout, settings } = get()
        if (settingsLocked && key !== 'sound') return false
        if (settings.morfis && MORFIS_OFF.includes(key)) return false
        if (key === 'dmShuffle' && on && !isSoloLayout(groupsLayout)) return false
        set((s) => void (s.settings[key] = on))
        return true
      },
      setCount: (key, value) => {
        if (get().settingsLocked) return false
        const [min, max] = COUNT_RANGE[key]
        set((s) => void (s.settings[key] = Math.min(max, Math.max(min, Math.round(value)))))
        return true
      },
      update: (fn) => set((s) => fn(s.game)),

      selectPack: (pack) =>
        set((s) => {
          s.game.selectedPack = pack
        }),
      continueAfterPackSelection: () =>
        get().setScreen(get().gameMode === 'OnlineHost' ? 'HostOnlineGame' : 'StartLocalGame'),

      addPlayer: (name) =>
        set((s) => {
          M.addPlayer(s.game, s.nextPlayerId, name)
          s.nextPlayerId++
        }),
      renamePlayer: (id, name) =>
        set((s) => {
          if (s.game.players[id]) s.game.players[id].name = name
        }),
      removePlayer: (id) => set((s) => M.removePlayer(s.game, id)),

      setGroupsLayout: (layout) => set((s) => void (s.groupsLayout = layout)),

      /** AssignGroupsController.Next: commit layout, assign corruptions, hand to the DM. */
      commitGroups: (layout, names) => {
        set((s) => {
          const g = s.game
          M.clearAllGroups(g)
          g.dmIdOverride = layout.dmPlayerId
          g.dmHistory = [layout.dmPlayerId]
          layout.groups.forEach((grp, i) => {
            const group = M.createGroup(g, names[i])
            for (const pid of grp.playerIds) g.players[pid].groupId = group.id
          })
          s.groupsLayout = layout
          s.settingsLocked = true
          dealCorruptions(s)
        })
        get().startMutex(dmPlayer().name, 'I am ', 'TopicSelection')
      },

      setTopicChoice: (fn) => set((s) => fn(s.topicChoice)),

      /** TopicSelectionController.OnEnable: only reload on a genuinely new round. */
      loadTopicsForRound: () =>
        set((s) => {
          if (s.topicChoice.loadedForRound === s.game.currentRound) return
          s.topicChoice.shufflesRemaining = CONFIG.startingShuffles
          s.topicChoice.versusSelected = true
          s.topicChoice.versus = M.getRandomTopic(s.game, 'Versus', CONFIG.seriousness)
          s.topicChoice.scenario = M.getRandomTopic(s.game, 'Scenarios', CONFIG.seriousness)
          if (s.topicChoice.versus || s.topicChoice.scenario) s.topicChoice.loadedForRound = s.game.currentRound
        }),
      shuffleTopics: () =>
        set((s) => {
          if (s.topicChoice.shufflesRemaining <= 0) return
          s.topicChoice.shufflesRemaining--
          s.topicChoice.versus = M.getRandomTopic(s.game, 'Versus', CONFIG.seriousness)
          s.topicChoice.scenario = M.getRandomTopic(s.game, 'Scenarios', CONFIG.seriousness)
        }),
      selectTopic: () => {
        const t = get().topicChoice
        const topic = t.versusSelected ? t.versus : t.scenario
        if (!topic) return
        set((s) => void (s.game.currentTopic = topic))
        get().setScreen(afterTopic())
      },

      setMetrics: (metrics) => set((s) => void (s.game.selectedMetrics = metrics)),

      startMutex: (name, prefix, next, kind, nextDm) => {
        set((s) => void (s.mutex = { name, prefix, next, ...(nextDm && { nextDm }) }))
        get().setScreen('PlayerMutex', kind)
      },
      exitMutex: () => {
        const m = get().mutex
        if (m) get().setScreen(m.next)
      },

      startCorruptionSequence: () => {
        const g = get().game
        // Corruptions off: no handout, straight to the DM.
        const order = isOn(get().settings, 'corruptions') ? M.nonDmPlayers(g).map((p) => p.id) : []
        set((s) => {
          s.corruptionOrder = order
          s.corruptionIndex = 0
          s.debateDone = false
        })
        if (order.length) get().startMutex(g.players[order[0]].name, 'I am ', 'CorruptionDisplay')
        // Corruptions off: the DM, who just assigned the positions, keeps the phone.
        else get().setScreen('DMDisplay')
      },
      advanceCorruptionSequence: () => {
        set((s) => void s.corruptionIndex++)
        const { corruptionIndex, corruptionOrder, game } = get()
        if (corruptionIndex < corruptionOrder.length)
          get().startMutex(game.players[corruptionOrder[corruptionIndex]].name, 'I am ', 'CorruptionDisplay')
        else get().startMutex(dmPlayer().name, 'I am ', 'DMDisplay')
      },

      finishDebate: () => {
        set((s) => void (s.debateDone = true))
        get().setScreen('Accusations')
      },

      startVotingSequence: () => {
        const groups = M.groupList(get().game)
        set((s) => {
          s.votingGroupOrder = groups.map((g) => g.id)
          s.votingGroupIndex = 0
          s.isDMMetricVoting = false
          s.isDMRankVoting = false
        })
        if (teamsVote()) return get().startMutex(groups[0].name, groupPrefix(get().game, groups[0].id), 'Voting')
        // Only the DM votes: on the metrics, or with Metrics off, ranking the teams as they would
        // have. The DM is holding the phone (the debate or the objections just ended).
        startDMVote(isOn(get().settings, 'metrics') ? 'metrics' : 'rank', false)
      },

      /** VotingController.Next in group mode, then GameManager.AdvanceVotingSequence. */
      submitGroupBallot: (ranked) => {
        set((s) => {
          M.applyGroupBallot(s.game, ranked)
          s.votingGroupIndex++
        })
        const { votingGroupIndex, votingGroupOrder, game } = get()
        if (votingGroupIndex < votingGroupOrder.length) {
          const groupId = votingGroupOrder[votingGroupIndex]
          get().startMutex(game.groups[groupId].name, groupPrefix(game, groupId), 'Voting')
        } else {
          const scale = voteScale()
          set((s) => M.finalizeGroupVoting(s.game, scale))
          if (isOn(get().settings, 'metrics')) startDMVote('metrics', true)
          else get().setScreen('Scoreboard')
        }
      },
      submitMetricBallot: (slotGroupIds) => {
        const doubled = !teamsVote()
        const scale = voteScale()
        set((s) => M.applyMetricBallot(s.game, slotGroupIds, doubled, scale))
        get().setScreen('Scoreboard')
      },
      submitDMRankBallot: (ranked) => {
        const scale = voteScale()
        set((s) => {
          M.applyGroupBallot(s.game, ranked)
          M.finalizeGroupVoting(s.game, scale)
        })
        get().setScreen('Scoreboard')
      },

      playTransition: (text, kind, action) => set((s) => void (s.transition = { id: ++transitionId, text, kind, action })),
      endTransition: () => set((s) => void (s.transition = null)),

      startNextRound: () => {
        const g = get().game
        if (g.currentRound < get().settings.rounds) {
          set((s) => {
            M.commitRoundScores(s.game)
            s.game.currentRound++
            s.game.selectedMetrics = []
            M.resetAccusations(s.game)
            if (s.settings.dmShuffle) {
              M.swapDm(s.game, M.pickNextDm(s.game))
              s.groupsLayout = layoutOf(s.game, s.groupsLayout)
            }
            dealCorruptions(s)
          })
          // With Topic Rotation off the topic carries on, so the round opens past Topic Selection.
          const first = keepsTopic(get()) ? afterTopic() : 'TopicSelection'
          // A new DM has to be handed the phone first, and told they're the DM now.
          if (get().settings.dmShuffle) get().startMutex(dmPlayer().name, 'I am ', first, 'nextRound', true)
          else get().setScreen(first, 'nextRound')
        } else {
          get().setScreen('Scoreboard', 'nextRound')
        }
      },

      newGame: () => {
        set((s) => {
          const g = s.game
          g.selectedMetrics = []
          g.selectedPack = 'Default'
          g.seenTopicIds = []
          g.currentTopic = null
          M.resetCorruptions(g)
          M.resetAllScores(g)
          M.resetAccusations(g)
          M.clearAllGroups(g)
          g.currentRound = 1
          s.groupsLayout = null
          s.topicChoice = emptyTopicChoice()
          s.gameMode = 'Local'
          s.settingsLocked = false
        })
        get().setScreen('PackSelection', 'newGame')
      },
    }
  }),
)

// Every settings change is saved for the next launch.
useGame.subscribe((s, prev) => {
  if (s.settings !== prev.settings) saveSettings(s.settings)
})

/** Convenience selectors. */
export const selectDm = (s: Store) => s.game.players[M.dmId(s.game)]
