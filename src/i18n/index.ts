// Localization. `gametext.json` is the Unity "GametextReal" string table exported verbatim;
// `CODE_STRINGS` holds the bilingual strings the Unity controllers built in C#.
import { useGame } from '../game/store'
import type { Language, Metric } from '../game/types'
import gametext from './gametext.json'

type Entry = { en: string; is: string }

const CODE_STRINGS = {
  IAmPrefix: { en: 'I am ', is: 'Ég er ' },
  WeArePrefix: { en: 'We are ', is: 'Við erum ' },
  /** Under "Hand the Phone to" when DM Shuffle has picked a new moderator. */
  Mutex_next_dm: { en: 'the next DM', is: 'næsta þingstjóra' },
  Civilian: { en: 'Civilian', is: 'Borgari' },
  CivilianText: { en: 'You have no corruption. Debate honestly!', is: 'Þú hefur enga spillingu. Rökræddu heiðarlega!' },
  SpeechType: { en: 'Speech', is: 'Ræða' },
  InterruptionType: { en: 'Interruption', is: 'Frammíkall' },
  BetrayalType: { en: 'Betrayal', is: 'Svik' },
  StolenPoints: { en: 'Stolen Points', is: 'Stolin stig' },
  AccuserSelected: { en: 'Click on the player that {0} is accusing!', is: 'Smelltu á leikmanninn sem {0} er að ásaka!' },
  TargetSelected: { en: '{0} is accusing {1}!\nWas the guess correct?', is: '{0} ásakar {1}!\nVar ágiskunin rétt?' },
  DiscussionModerator: { en: 'Discussion Moderator', is: 'Discussion Moderator' },
  GroupN: { en: 'Group {0}', is: 'Hópur {0}' },
  For: { en: 'For', is: 'For' },
  Against: { en: 'Against', is: 'Against' },
  NoTopic: { en: 'No topic available', is: 'No topic available' },
  // Metric names: party words (Unity: Comedy, Creativity, On Topic, Factual, Enthusiasm).
  Metric_funny: { en: 'Funny', is: 'Fyndni' },
  Metric_creative: { en: 'Creative', is: 'Skapandi' },
  Metric_on_topic: { en: 'On Topic', is: 'Við efnið' },
  Metric_facts: { en: 'Facts', is: 'Staðreyndir' },
  Metric_passion: { en: 'Passion', is: 'Ástríða' },
  /** The DM's third pick when Team Voting is off with 4+ teams (not in Unity). */
  Vote_best_overall: { en: 'Best Overall', is: 'Best í heild' },
  /** Metric Selection's note, read before the header (Unity's came after it: "You can choose…"). */
  Metrics_share_note: {
    en: 'You decide whether to tell the players which metrics you pick.',
    is: 'Þú ræður hvort þú segir leikmönnunum hvaða mælikvarða þú velur.',
  },
  // Game Setup and Sound (not in Unity).
  Menu_game_setup: { en: 'Game Setup', is: 'Uppsetning' },
  Menu_sound: { en: 'Sound', is: 'Hljóð' },
  Setting_metrics: { en: 'Metrics', is: 'Mælikvarðar' },
  Setting_corruptions: { en: 'Corruptions', is: 'Spillingar' },
  Setting_dm_shuffle: { en: 'DM Shuffle', is: 'DM Stokkun' },
  Setting_morfis: { en: 'Morfís', is: 'Morfís' },
  Setting_team_voting: { en: 'Team Voting', is: 'Liðskosningar' },
  Setting_topic_rotation: { en: 'Topic Rotation', is: 'Efnis skipting' },
  /** Beside the count: "3 Rounds", "1 Round". */
  Setting_rounds: { en: 'Rounds', is: 'Umferðir' },
  Setting_round: { en: 'Round', is: 'Umferð' },
  /** Beside the minutes on the DM screen's timer for each team's turn: "2 Minutes", "1 Minute". */
  Setting_minutes: { en: 'Minutes', is: 'Mínútur' },
  Setting_minute: { en: 'Minute', is: 'Mínúta' },
  Settings_morfis_note: { en: 'Morfís: just debating, no extras', is: 'Morfís: bara rökræður, ekkert aukalega' },
  Settings_locked: { en: 'Locked until the game ends', is: 'Læst þar til leiknum lýkur' },
  Settings_dm_shuffle_teams: { en: 'DM Shuffle needs every team to be one player', is: 'DM Stokkun krefst eins leikmanns í hverju liði' },
  DM_time_up: { en: "Time's up!", is: 'Tíminn er búinn!' },
  DM_all_groups_done: { en: 'Every group has made its case', is: 'Allir hópar hafa flutt mál sitt' },
  DM_shuffle_drop_error: { en: 'DM Shuffle is on: teams can only have one player', is: 'DM Stokkun er á: aðeins einn leikmaður í hverju liði' },
  // Rulebook (Unity showed one English image, "Frame 8").
  Rules_play_title: { en: 'How to play', is: 'Svona spilarðu' },
  Rules_play_goal: {
    en: 'The goal of the game is to take turns debating fun or ridiculous topics, in teams or as individuals.',
    is: 'Markmið leiksins er að skiptast á að rökræða skemmtileg eða fáránleg umræðuefni, í liðum eða hver fyrir sig.',
  },
  Rules_play_round: {
    en: 'At the start of each round, a topic is chosen and players are assigned sides.',
    is: 'Í upphafi hverrar umferðar er umræðuefni valið og leikmönnum skipt í lið með og á móti.',
  },
  Rules_play_moderator: {
    en: 'One player acts as the Moderator, keeping track of corruptions and keeping the debates moving.',
    is: 'Einn leikmaður er Þingstjóri, sem heldur utan um spillingarnar og heldur umræðunum gangandi.',
  },
  Rules_corruption_title: { en: 'Corruptions', is: 'Spillingar' },
  Rules_corruption_secret: {
    en: 'At the start of each round, players secretly receive a corruption: a task that gives them extra ways to earn points.',
    is: 'Í upphafi hverrar umferðar fá leikmenn leynilega spillingu: verkefni sem gefur þeim fleiri leiðir til að vinna sér inn stig.',
  },
  Rules_corruption_complete: {
    en: 'During the debate, players who received a corruption have to carry it out.',
    is: 'Í umræðunum þurfa leikmenn sem fengu spillingu að klára verkefnið sitt.',
  },
  Rules_corruption_accuse: {
    en: "But if other players notice what you're doing, they can call you out, accuse you of corruption and take the points from you.",
    is: 'En ef aðrir leikmenn taka eftir því hvað þú ert að bralla geta þeir ásakað þig um spillingu og stolið stigunum af þér.',
  },
  Rules_win_title: { en: 'How to win', is: 'Svona vinnurðu' },
  Rules_win_end: {
    en: 'The game ends after {0} rounds. The player with the most points wins!',
    is: 'Leiknum lýkur eftir {0} umferðir. Sá sem er með flest stig vinnur!',
  },
  Rules_win_end_one: {
    en: 'The game ends after one round. The player with the most points wins!',
    is: 'Leiknum lýkur eftir eina umferð. Sá sem er með flest stig vinnur!',
  },
  // Scoreboard phases and result (Unity: English only).
  Score_group_votes: { en: 'Group Votes', is: 'Atkvæði hópa' },
  /** The votes phase when the DM ranked the teams (Team Voting off, or two teams, with Metrics off). */
  Score_dm_votes: { en: "Moderator's Votes", is: 'Atkvæði þingstjóra' },
  Score_metric: { en: 'Points for {0}', is: 'Mælikvarði: {0}' },
  Score_best_overall: { en: 'Points for Best Overall', is: 'Best í heild' },
  Score_corruptions: { en: 'Corruptions', is: 'Spillingar' },
  Score_penalties: { en: 'Penalties', is: 'Refsistig' },
  /** The key under the scoreboard's header (not in Unity): what the green and red bars are. */
  Score_skip: { en: 'Tap to skip', is: 'Smelltu til að sleppa' },
  Score_key_votes: { en: 'Votes', is: 'Atkvæði' },
  Score_key_corruptions: { en: 'Corruptions', is: 'Spillingar' },
  Score_wins: { en: '{0} Wins!', is: '{0} vinnur!' },
  /** Several winners: "{0} & {1}" / "{0} og {1}", the plural verb. */
  Score_tie_wins: { en: '{0} Win!', is: '{0} vinna!' },
  And: { en: '&', is: 'og' },
  Next_round: { en: 'Next Round', is: 'Næsta umferð' },
  // End of the debate: corruptions check, then the objections (accusations) screen.
  Corruptions_check: {
    en: 'Have you marked every corruption that was completed?',
    is: 'Er búið að merkja við allar spillingar sem tókust?',
  },
  Not_yet: { en: 'Not yet', is: 'Ekki enn' },
  Yes: { en: 'Yes', is: 'Já' },
  Objections_title: { en: 'Any objections?', is: 'Einhver mótmæli?' },
  No_corruption: { en: '{0} has no corruption', is: '{0} er ekki með spillingu' },
  No_active_corruptions: { en: 'No Active Corruptions', is: 'Engar virkar spillingar' },
  // Transition title cards (Unity: English only).
  Transition_round: { en: 'Round {0}', is: 'Umferð {0}' },
  Transition_new_game: { en: 'Starting New Game!', is: 'Nýr leikur hefst!' },
  Transition_try_again: { en: "Let's try this again...", is: 'Reynum aftur...' },
} satisfies Record<string, Entry>

const TABLE: Record<string, Entry> = { ...(gametext as Record<string, Entry>), ...CODE_STRINGS }

export type StringKey = keyof typeof CODE_STRINGS | keyof typeof gametext

/** Each metric's display name. */
export const METRIC_NAMES: Record<Metric, StringKey> = {
  Comedy: 'Metric_funny',
  Creativity: 'Metric_creative',
  OnTopic: 'Metric_on_topic',
  Factual: 'Metric_facts',
  Enthusiasm: 'Metric_passion',
}

/** "A", "A & B", "A, B & C" in the given language. */
export function listNames(lang: Language, names: string[]) {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} ${translate(lang, 'And')} ${names[names.length - 1]}`
}

export function translate(lang: Language, key: StringKey, ...args: (string | number)[]): string {
  const entry = TABLE[key]
  let s = entry ? entry[lang] || entry.en : String(key)
  args.forEach((a, i) => (s = s.replace(`{${i}}`, String(a))))
  return s
}

export function useLang(): Language {
  return useGame((s) => s.language)
}

export function useT() {
  const lang = useLang()
  return (key: StringKey, ...args: (string | number)[]) => translate(lang, key, ...args)
}

/** Picks the language-specific value (e.g. a header sprite or a CSV column). */
export function useLocalized<T>(en: T, is: T): T {
  return useLang() === 'is' ? is : en
}
